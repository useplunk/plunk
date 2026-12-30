import type {NextFunction, Request, Response} from 'express';
import request from 'supertest';
import {describe, expect, it} from 'vitest';

import {HttpException} from '../../exceptions/index.js';
import {ChildControllers, Controller, Get, Middleware, Post, Server} from '../routing.js';

const mark =
  (name: string) =>
  (_req: Request, res: Response, next: NextFunction): void => {
    res.locals.seen = [...(res.locals.seen ?? []), name];
    next();
  };

let receivedQuery: unknown;

class Child {
  public leaf(_req: Request, res: Response) {
    res.json({route: 'leaf'});
  }
}

class Parent {
  private readonly name = 'parent';

  public root(_req: Request, res: Response) {
    res.json({route: 'root', name: this.name});
  }

  public fixed(_req: Request, res: Response) {
    res.json({route: 'fixed'});
  }

  public byId(req: Request, res: Response) {
    res.json({route: 'byId', id: req.params.id, seen: res.locals.seen});
  }

  public query(req: Request, res: Response) {
    receivedQuery = req.query;
    res.sendStatus(204);
  }

  public async rejects(_req: Request, _res: Response) {
    await Promise.resolve();
    throw new HttpException(409, 'async failure');
  }

  public throws(_req: Request, _res: Response) {
    throw new HttpException(422, 'sync failure');
  }
}

// Applied as calls: this file is compiled without the decorator syntax the controllers use
const decorate = (prototype: object, member: string, ...decorators: MethodDecorator[]) => {
  const descriptor = Object.getOwnPropertyDescriptor(prototype, member)!;
  for (const decorator of decorators.reverse()) decorator(prototype, member, descriptor);
};
decorate(Child.prototype, 'leaf', Get('leaf'));
Controller('child')(Child);
// In the reverse of the order they are written in, which must not decide which one matches
decorate(Parent.prototype, 'query', Post('query'));
decorate(Parent.prototype, 'byId', Get(':id'), Middleware([mark('first'), mark('second')]));
decorate(Parent.prototype, 'fixed', Get('fixed'));
decorate(Parent.prototype, 'rejects', Post('rejects'));
decorate(Parent.prototype, 'throws', Post('throws'), Middleware([mark('first')]));
decorate(Parent.prototype, 'root', Get(''));
Controller('parent')(Parent);
ChildControllers([new Child()])(Parent);

class TestServer extends Server {
  public constructor() {
    super();
    this.addControllers([new Parent()]);
    this.app.use((error: Error, _req: Request, res: Response, _next: NextFunction) => {
      res.status(error instanceof HttpException ? error.code : 500).json({message: error.message});
    });
  }
}

const app = new TestServer().app;

describe('controller routing', () => {
  it('mounts a route on the controller path itself, bound to the controller', async () => {
    expect((await request(app).get('/parent')).body).toEqual({route: 'root', name: 'parent'});
  });

  it('matches routes in the order they are written', async () => {
    expect((await request(app).get('/parent/fixed')).body).toEqual({route: 'fixed'});
  });

  it('runs middleware in order before the handler', async () => {
    expect((await request(app).get('/parent/7')).body).toEqual({route: 'byId', id: '7', seen: ['first', 'second']});
  });

  it('mounts child controllers under the parent', async () => {
    expect((await request(app).get('/parent/child/leaf')).body).toEqual({route: 'leaf'});
  });

  it('reads nested and repeated query parameters', async () => {
    await request(app).post('/parent/query?a[b]=1&types[]=x&types[]=y&tag=1&tag=2');
    expect(receivedQuery).toEqual({a: {b: '1'}, types: ['x', 'y'], tag: ['1', '2']});
  });

  // Without this an error in a route leaves its request hanging
  it.each([
    ['rejects', 409, 'async failure'],
    ['throws', 422, 'sync failure'],
  ])('hands an error to the error handler when a route %s', async (path, status, message) => {
    const res = await request(app).post(`/parent/${path}`).timeout(5000);
    expect([res.status, res.body.message]).toEqual([status, message]);
  });

  it('refuses a class without @Controller', () => {
    class Plain {}
    class Broken extends Server {
      public constructor() {
        super();
        this.addControllers([new Plain()]);
      }
    }
    expect(() => new Broken()).toThrow('Plain is not a @Controller');
  });
});
