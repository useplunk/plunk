import cookies from 'cookie-parser';
import type {NextFunction, Request, Response} from 'express';
import request from 'supertest';
import {beforeEach, describe, expect, it} from 'vitest';

import {factories} from '../../../../../test/helpers';
import {SessionService} from '../../services/SessionService';
import {Projects} from '../Projects';
import {Server} from '../../utils/routing.js';

class TestServer extends Server {
  public constructor() {
    super();
    this.app.use(cookies());
    this.addControllers([new Projects()]);
    this.app.use((error: {code?: number; message: string}, _req: Request, res: Response, _next: NextFunction) => {
      res.status(typeof error.code === 'number' ? error.code : 500).json({message: error.message});
    });
  }

  public get express() {
    return this.app;
  }
}

const app = new TestServer().express;

describe.each(['setup-state', 'security', 'security/deliverability'])('GET /projects/:id/%s', route => {
  let projectId: string;
  let userId: string;
  let key: string;

  beforeEach(async () => {
    const {user, project} = await factories.createUserWithProject();
    projectId = project.id;
    userId = user.id;
    ({key} = await factories.createApiKey({projectId}));
  });

  const get = (id: string) => request(app).get(`/projects/${id}/${route}`);

  it('answers a secret key about its own project', async () => {
    const res = await get(projectId).set('Authorization', `Bearer ${key}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('does not answer it about another project', async () => {
    const {project: other} = await factories.createUserWithProject();
    expect((await get(other.id).set('Authorization', `Bearer ${key}`)).status).toBe(404);
  });

  it('answers a member, and only about projects they belong to', async () => {
    const {project: other} = await factories.createUserWithProject();
    const asMember = (id: string) =>
      get(id)
        .set('Cookie', `${SessionService.COOKIE_NAME}=${SessionService.sign(userId)}`)
        .set('X-Project-Id', projectId);

    expect((await asMember(projectId)).status).toBe(200);
    expect((await asMember(other.id)).status).toBe(404);
  });
});
