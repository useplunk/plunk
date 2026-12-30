import type {Request} from 'express';

import {HttpException} from '../exceptions/index.js';

/** A parameter from the route's path, such as `id` in `:id`. Express types it as a list too, which only a wildcard gives. */
export function routeParam(req: Request, name: string): string {
  const value = req.params[name];
  if (typeof value !== 'string') {
    throw new HttpException(400, `${name} is required`);
  }
  return value;
}
