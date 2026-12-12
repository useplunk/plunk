import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';

import {Controller, Get, Middleware, Server} from '@overnightjs/core';
import type {NextFunction, Request, Response} from 'express';
import request from 'supertest';
import {describe, expect, it} from 'vitest';

import {HttpException} from '../exceptions/index.js';
import {CatchAsync} from '../utils/asyncHandler.js';

/**
 * Overnight builds its routers with the Express 4 it bundles, which ignores the promise a handler
 * returns: an error thrown by an async route leaves the request hanging. `CatchAsync` hands it to
 * the error handler instead, so every route needs it.
 */
class Probe {
  public async asyncThrow(_req: Request, _res: Response) {
    await Promise.resolve();
    throw new HttpException(409, 'async failure');
  }

  public async afterMiddleware(_req: Request, _res: Response) {
    throw new Error('unexpected');
  }
}

// Applied as calls: this file is compiled without the decorator syntax the controllers use
const decorate = (member: keyof Probe, ...decorators: MethodDecorator[]) => {
  const descriptor = Object.getOwnPropertyDescriptor(Probe.prototype, member)!;
  for (const decorator of decorators.reverse()) decorator(Probe.prototype, member, descriptor);
  Object.defineProperty(Probe.prototype, member, descriptor);
};
decorate('asyncThrow', Get('async'), CatchAsync as MethodDecorator);
decorate(
  'afterMiddleware',
  Get('after-middleware'),
  Middleware([(_req, _res, next) => next()]),
  CatchAsync as MethodDecorator,
);
Controller('probe')(Probe);

class ProbeServer extends Server {
  public constructor() {
    super();
    this.addControllers([new Probe()]);
    this.app.use((error: Error, _req: Request, res: Response, _next: NextFunction) => {
      res.status(error instanceof HttpException ? error.code : 500).json({message: error.message});
    });
  }
}

const app = new ProbeServer().app;

describe('errors thrown by a controller route', () => {
  it.each([
    ['/probe/async', 409, 'async failure'],
    ['/probe/after-middleware', 500, 'unexpected'],
  ])('%s reaches the error handler', async (path, status, message) => {
    const res = await request(app).get(path).timeout(5000);

    expect(res.status).toBe(status);
    expect(res.body.message).toBe(message);
  });

  it('every controller route is wrapped', () => {
    const root = join(__dirname, '../controllers');
    const files = readdirSync(root, {recursive: true, encoding: 'utf8'}).filter(
      f => f.endsWith('.ts') && !f.includes('__tests__'),
    );
    const unwrapped: string[] = [];

    for (const file of files) {
      const source = readFileSync(join(root, file), 'utf8');
      // A route's decorators run from its HTTP decorator down to the method it sits on
      for (const match of source.matchAll(
        /@(?:Get|Post|Put|Patch|Delete)\(((?:(?!\n\n)[\s\S])*?)\n\s*(?:public|private|protected) (?:async )?(\w+)/g,
      )) {
        if (!match[0].includes('@CatchAsync')) unwrapped.push(`${file}: ${match[2]}`);
      }
    }

    expect(files.length).toBeGreaterThan(10);
    expect(unwrapped).toEqual([]);
  });
});
