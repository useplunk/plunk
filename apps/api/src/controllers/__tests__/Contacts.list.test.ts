import cookies from 'cookie-parser';
import request from 'supertest';
import {describe, expect, it} from 'vitest';

import {factories, getPrismaClient} from '../../../../../test/helpers';
import {SessionService} from '../../services/SessionService';
import {Server} from '../../utils/routing.js';
import {Contacts} from '../Contacts';

class TestServer extends Server {
  public constructor() {
    super();
    this.app.use(cookies());
    this.addControllers([new Contacts()]);
  }

  public get express() {
    return this.app;
  }
}

const app = new TestServer().express;
const prisma = getPrismaClient();

describe('GET /contacts?email=', () => {
  it('finds the exact address behind a full page of newer ones that contain it', async () => {
    const {project, user} = await factories.createUserWithProject();
    const cookie = `${SessionService.COOKIE_NAME}=${SessionService.sign(user.id)}`;
    const list = (query: Record<string, string>) =>
      request(app).get('/contacts').query(query).set('Cookie', cookie).set('X-Project-Id', project.id);

    await prisma.contact.create({
      data: {projectId: project.id, email: 'an@example.com', createdAt: new Date('2026-01-01')},
    });
    await prisma.contact.createMany({
      data: Array.from({length: 100}, (_, i) => ({projectId: project.id, email: `person${i}an@example.com`})),
    });

    const search = await list({search: 'an@example.com', limit: '100'});
    expect(search.body.data).toHaveLength(100);
    expect(search.body.data.map((c: {email: string}) => c.email)).not.toContain('an@example.com');

    const exact = await list({email: 'An@Example.com', search: 'an@example.com', limit: '100'});
    expect(exact.status).toBe(200);
    expect(exact.body.data.map((c: {email: string}) => c.email)).toEqual(['an@example.com']);
    expect(exact.body).toMatchObject({total: 1, hasMore: false});
  });
});
