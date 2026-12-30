import express, {type Express, type RequestHandler, Router} from 'express';

/**
 * Decorators that turn a class into an Express router, and the server that mounts them:
 *
 * @Controller('contacts')
 * class Contacts {
 *   @Get(':id')
 *   @Middleware([requireAuth])
 *   public async get(req: Request, res: Response) { ... }
 * }
 */

type Verb = 'get' | 'post' | 'put' | 'patch' | 'delete';

interface Route {
  verb?: Verb;
  path?: string;
  middleware: RequestHandler[];
}

interface ControllerDefinition {
  path?: string;
  children: object[];
  /** Keyed by method name */
  routes: Map<string, Route>;
}

/** Keyed by the controller's prototype, which method and class decorators can both reach */
const definitions = new WeakMap<object, ControllerDefinition>();

function definitionOf(prototype: object): ControllerDefinition {
  let definition = definitions.get(prototype);
  if (!definition) {
    definition = {children: [], routes: new Map()};
    definitions.set(prototype, definition);
  }
  return definition;
}

function routeOf(prototype: object, method: string | symbol): Route {
  const {routes} = definitionOf(prototype);
  const name = String(method);
  let route = routes.get(name);
  if (!route) {
    route = {middleware: []};
    routes.set(name, route);
  }
  return route;
}

export function Controller(path: string): ClassDecorator {
  return target => {
    definitionOf(target.prototype).path = `/${path}`;
  };
}

/** Mounts other controllers under this one's path */
export function ChildControllers(children: object[]): ClassDecorator {
  return target => {
    definitionOf(target.prototype).children = children;
  };
}

/** Runs before the route's handler, in the order given */
export function Middleware(middleware: RequestHandler | RequestHandler[]): MethodDecorator {
  return (prototype, method) => {
    routeOf(prototype, method).middleware = [middleware].flat();
  };
}

function verbDecorator(verb: Verb) {
  return (path?: string): MethodDecorator =>
    (prototype, method) => {
      Object.assign(routeOf(prototype, method), {verb, path: path === undefined ? '/' : `/${path}`});
    };
}

export const Get = verbDecorator('get');
export const Post = verbDecorator('post');
export const Put = verbDecorator('put');
export const Patch = verbDecorator('patch');
export const Delete = verbDecorator('delete');

function createRouter(controller: object): {path: string; router: Router} {
  const prototype = Object.getPrototypeOf(controller) as Record<string, unknown>;
  const definition = definitions.get(prototype);
  if (!definition?.path) {
    throw new Error(`${controller.constructor.name} is not a @Controller`);
  }

  const router = Router();
  const handlers = controller as Record<string, RequestHandler>;

  // In the order the methods are written, not the order the decorators ran: Express takes the first match
  for (const name of Object.getOwnPropertyNames(prototype)) {
    const route = definition.routes.get(name);
    if (route?.verb && route.path) {
      router[route.verb](route.path, ...route.middleware, (req, res, next) => handlers[name]!(req, res, next));
    }
  }

  for (const child of definition.children) {
    const mounted = createRouter(child);
    router.use(mounted.path, mounted.router);
  }

  return {path: definition.path, router};
}

export class Server {
  public readonly app: Express = express();

  public constructor() {
    // Reads nested keys and arrays (`a[b]=c`, `types[]=x`), which the default parser leaves as plain text
    this.app.set('query parser', 'extended');
  }

  protected addControllers(controllers: object[]): void {
    for (const controller of controllers) {
      const {path, router} = createRouter(controller);
      this.app.use(path, router);
    }
  }
}
