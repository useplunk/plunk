import {randomUUID} from 'node:crypto';

import cookies from 'cookie-parser';
import express, {json} from 'express';
import request from 'supertest';
import {describe, expect, it} from 'vitest';

import {factories, getPrismaClient} from '../../../../../test/helpers';
import {SessionService} from '../../services/SessionService';
import {UserService} from '../../services/UserService';
import {countAttempt} from '../../utils/attempts';
import {Auth} from '../Auth';

const prisma = getPrismaClient();

function createApp() {
  const app = express();
  const controller = new Auth();

  app.use(cookies());
  app.use(json());
  app.post('/auth/login', (req, res, next) => controller.login(req, res, next));
  app.post('/auth/signup', (req, res, next) => controller.signup(req, res, next));
  app.post('/auth/reset-password', (req, res, next) => controller.resetPassword(req, res, next));
  app.use((error: {code?: number; message: string}, _req: express.Request, res: express.Response, _next: unknown) => {
    res.status(typeof error.code === 'number' ? error.code : 500).json({message: error.message});
  });

  return app;
}

const app = createApp();

const uniqueEmail = () => `auth-${randomUUID()}@example.com`;

const login = (email: string, password: string) => request(app).post('/auth/login').send({email, password});

const signedIn = (res: request.Response) =>
  ((res.headers['set-cookie'] as unknown as string[] | undefined) ?? []).some(c =>
    c.startsWith(`${SessionService.COOKIE_NAME}=ey`),
  );

describe('Auth', () => {
  it('stops accepting the old password as soon as it is reset, even with the account cached', async () => {
    const user = await factories.createUser({email: uniqueEmail(), password: 'old-password-1'});
    expect(signedIn(await login(user.email, 'old-password-1'))).toBe(true);
    await UserService.email(user.email);

    const token = await UserService.issueToken('passwordReset', user);
    const reset = await request(app).post('/auth/reset-password').send({token, newPassword: 'new-password-1'});
    expect(reset.status).toBe(200);

    expect(signedIn(await login(user.email, 'old-password-1'))).toBe(false);
    expect(signedIn(await login(user.email, 'new-password-1'))).toBe(true);
  });

  it('lets a reset link be used once, even by two requests at the same time', async () => {
    const user = await factories.createUser({email: uniqueEmail()});
    const token = await UserService.issueToken('passwordReset', user);

    const results = await Promise.all([
      request(app).post('/auth/reset-password').send({token, newPassword: 'first-password-1'}),
      request(app).post('/auth/reset-password').send({token, newPassword: 'second-password-1'}),
    ]);

    expect(results.map(r => r.status).sort()).toEqual([200, 400]);
  });

  it('answers an account without a password like a wrong password, without revealing its id', async () => {
    const user = await prisma.user.create({data: {email: uniqueEmail(), type: 'PASSWORD'}});

    const res = await login(user.email, 'anything-1');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({message: 'Incorrect email or password'});
    expect(JSON.stringify(res.body)).not.toContain(user.id);
  });

  it('finds an account whatever the case of the email typed', async () => {
    const email = uniqueEmail();
    await request(app).post('/auth/signup').send({email: email.toUpperCase(), password: 'password-123'});

    const stored = await prisma.user.findFirstOrThrow({where: {email: {equals: email, mode: 'insensitive'}}});
    expect(stored.email).toBe(email);

    const again = await request(app).post('/auth/signup').send({email, password: 'password-123'});
    expect(again.status).toBe(409);
    expect(again.body).toEqual({message: 'That email is already associated with another user'});
    expect(signedIn(await login(email.toUpperCase(), 'password-123'))).toBe(true);
  });

  it('refuses another spelling of a Gmail inbox that already has an account', async () => {
    const inbox = `auth${randomUUID().replaceAll('-', '')}`;
    const first = await request(app)
      .post('/auth/signup')
      .send({email: `${inbox}@gmail.com`, password: 'password-123'});
    expect(first.status).toBe(200);

    for (const variant of [
      `${inbox.slice(0, 3)}.${inbox.slice(3)}@gmail.com`,
      `${inbox}+spam@gmail.com`,
      `${inbox.toUpperCase()}@googlemail.com`,
    ]) {
      const again = await request(app).post('/auth/signup').send({email: variant, password: 'password-123'});
      expect(again.status).toBe(409);
      expect(again.body).toEqual({message: 'That email is already associated with another user'});
    }
  });

  it('keeps dots significant outside gmail.com, as Google Workspace domains do', async () => {
    const domain = `${randomUUID()}.example.com`;
    const first = await request(app)
      .post('/auth/signup')
      .send({email: `john.doe@${domain}`, password: 'password-123'});
    const second = await request(app)
      .post('/auth/signup')
      .send({email: `johndoe@${domain}`, password: 'password-123'});

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
  });

  it('counts a burst of attempts exactly, so none slip past the limit', async () => {
    const key = `test:attempts:${randomUUID()}`;

    const results = await Promise.all(Array.from({length: 10}, () => countAttempt(key, 3, 60)));

    expect(results.filter(r => r.allowed)).toHaveLength(3);
  });
});
