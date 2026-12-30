import cookies from 'cookie-parser';
import express, {type NextFunction, type Request, type Response} from 'express';
import request from 'supertest';
import {beforeEach, describe, expect, it} from 'vitest';

import {factories, getPrismaClient} from '../../../../../test/helpers';
import {SessionService} from '../../services/SessionService';
import {Emails} from '../Emails';
import {Projects} from '../Projects';
import {Server} from '../../utils/routing.js';

class TestServer extends Server {
  public constructor() {
    super();
    this.app.use(cookies());
    this.app.use(express.json());
    this.addControllers([new Emails(), new Projects()]);
    this.app.use((error: {code?: number; message: string}, _req: Request, res: Response, _next: NextFunction) => {
      res.status(typeof error.code === 'number' ? error.code : 500).json({message: error.message});
    });
  }

  public get express() {
    return this.app;
  }
}

const app = new TestServer().express;
const prisma = getPrismaClient();

describe('the first email', () => {
  let projectId: string;
  let user: {id: string; email: string};
  let cookie: string;

  beforeEach(async () => {
    const created = await factories.createUserWithProject();
    projectId = created.project.id;
    user = created.user;
    cookie = `${SessionService.COOKIE_NAME}=${SessionService.sign(user.id)}`;
  });

  const send = (domain: string) =>
    request(app).post('/emails/first').set('Cookie', cookie).set('X-Project-Id', projectId).send({domain});
  const setupState = async () =>
    (await request(app).get(`/projects/${projectId}/setup-state`).set('Cookie', cookie).set('X-Project-Id', projectId))
      .body.data;

  it('goes from the verified domain to the signed-in user, whatever else the body says', async () => {
    const domain = `first-${projectId}.com`;
    await factories.createDomain({projectId, domain, verified: true});

    const res = await request(app)
      .post('/emails/first')
      .set('Cookie', cookie)
      .set('X-Project-Id', projectId)
      .send({domain, to: 'someone@else.com', body: 'spam'});

    expect(res.status).toBe(201);
    const email = await prisma.email.findUniqueOrThrow({where: {id: res.body.id}, include: {contact: true}});
    expect(email.from).toBe(`hello@${domain}`);
    expect(email.contact.email).toBe(user.email.toLowerCase());
    expect(email.contact.subscribed).toBe(false);
    expect(email.body).not.toContain('spam');
    expect(email.sourceType).toBe('TRANSACTIONAL');
  });

  it.each(['template', 'workflow', 'campaign'] as const)('counts a first %s as content, in use or not', async kind => {
    expect((await setupState()).hasContent).toBe(false);

    if (kind === 'template') await factories.createTemplate({projectId});
    else if (kind === 'workflow') await factories.createWorkflow({projectId, enabled: false});
    else await factories.createCampaign({projectId});

    expect((await setupState()).hasContent).toBe(true);
  });

  it('is refused from a pending domain or another project’s', async () => {
    const {project: other} = await factories.createUserWithProject();
    await factories.createDomain({projectId, domain: `pending-${projectId}.com`, verified: false});
    await factories.createDomain({projectId: other.id, domain: `other-${projectId}.com`, verified: true});

    expect((await send(`pending-${projectId}.com`)).status).toBe(403);
    expect((await send(`other-${projectId}.com`)).status).toBe(403);
    expect(await prisma.email.count({where: {projectId}})).toBe(0);
  });

  it('is for the dashboard only', async () => {
    const {key} = await factories.createApiKey({projectId});
    const res = await request(app).post('/emails/first').set('Authorization', `Bearer ${key}`).send({domain: 'a.com'});
    expect(res.status).toBe(403);
  });

  it('shows in the setup state, without counting the sender as a contact', async () => {
    const domain = `state-${projectId}.com`;
    await factories.createDomain({projectId, domain, verified: true});
    expect(await setupState()).toMatchObject({latestEmailStatus: null, hasSentEmail: false, contactCount: 0});

    const {body} = await send(domain);
    expect(await setupState()).toMatchObject({latestEmailStatus: 'PENDING', hasSentEmail: false, contactCount: 0});

    await prisma.email.update({where: {id: body.id}, data: {status: 'BOUNCED'}});
    expect(await setupState()).toMatchObject({latestEmailStatus: 'BOUNCED', hasSentEmail: false});

    await prisma.email.update({where: {id: body.id}, data: {status: 'DELIVERED'}});
    await factories.createContact({projectId});
    expect(await setupState()).toMatchObject({latestEmailStatus: 'DELIVERED', hasSentEmail: true, contactCount: 1});
  });

  it('reads the last email of any kind the project sent, not received ones', async () => {
    const contact = await factories.createContact({projectId});
    const email = (
      sourceType: 'CAMPAIGN' | 'TRANSACTIONAL' | 'INBOUND',
      status: 'SENT' | 'BOUNCED' | 'RECEIVED',
      day: number,
    ) =>
      prisma.email.create({
        data: {
          projectId,
          contactId: contact.id,
          subject: 's',
          body: 'b',
          from: 'a@example.com',
          sourceType,
          status,
          createdAt: new Date(Date.UTC(2026, 0, day)),
        },
      });

    await email('INBOUND', 'RECEIVED', 5);
    expect(await setupState()).toMatchObject({latestEmailStatus: null, hasSentEmail: false});
    await email('TRANSACTIONAL', 'SENT', 1);
    await email('CAMPAIGN', 'BOUNCED', 2);
    expect(await setupState()).toMatchObject({latestEmailStatus: 'BOUNCED', hasSentEmail: true});
  });
});
