import express, {type NextFunction, type Request, type Response} from 'express';
import request from 'supertest';
import {beforeEach, describe, expect, it} from 'vitest';

import {factories, getPrismaClient} from '../../../../../test/helpers';
import {Server} from '../../utils/routing.js';
import {Emails} from '../Emails';

class TestServer extends Server {
  public constructor() {
    super();
    this.app.use(express.json());
    this.addControllers([new Emails()]);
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

describe('GET /emails/:id/attachments/:index', () => {
  let key: string;
  let emailId: string;

  const file = (filename: string, contentType: string, content: string) => ({
    filename,
    contentType,
    content: Buffer.from(content).toString('base64'),
    disposition: 'attachment',
  });
  const download = (index: number | string, secret = key) =>
    request(app).get(`/emails/${emailId}/attachments/${index}`).set('Authorization', `Bearer ${secret}`);

  beforeEach(async () => {
    const {project} = await factories.createUserWithProject();
    ({key} = await factories.createApiKey({projectId: project.id}));
    const contact = await factories.createContact({projectId: project.id});
    const email = await prisma.email.create({
      data: {
        projectId: project.id,
        contactId: contact.id,
        subject: 'Files',
        body: '',
        from: 'hello@acme.test',
        sourceType: 'INBOUND',
        status: 'RECEIVED',
        attachments: [
          file('page.html', 'text/html', '<script>alert(1)</script>'),
          file('résumé "final".txt', 'text/plain; x="\u2028"', 'hello'),
        ],
      },
    });
    emailId = email.id;
  });

  it('returns the file as a download, never as a page', async () => {
    const res = await download(0);

    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toMatch(/^attachment;/);
    expect(res.text).toBe('<script>alert(1)</script>');
  });

  it('copes with names and types that do not fit in a header', async () => {
    const res = await download(1);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/octet-stream');
    expect(res.headers['content-disposition']).toContain("filename*=UTF-8''r%C3%A9sum%C3%A9");
    expect(res.body.toString()).toBe('hello');
  });

  it('answers 404 for a file that is not there', async () => {
    expect((await download(2)).status).toBe(404);
  });

  it('needs a key of the same project', async () => {
    const {project: other} = await factories.createUserWithProject();
    const {key: otherKey} = await factories.createApiKey({projectId: other.id});

    expect((await download(0, otherKey)).status).toBe(404);
    expect((await request(app).get(`/emails/${emailId}/attachments/0`)).status).toBe(401);
  });
});
