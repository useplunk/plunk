import type {NextFunction, Request, Response} from 'express';
import {afterEach, describe, expect, it, vi} from 'vitest';

import {ValidationError} from '../../exceptions/index.js';
import {ActivityService} from '../../services/ActivityService.js';
import {EventService} from '../../services/EventService.js';
import {Activity} from '../Activity.js';
import {Events} from '../Events.js';

type Handler = (req: Request, res: Response, next: NextFunction) => unknown;

async function call(
  handler: Handler,
  {query = {}, params = {}}: {query?: Record<string, string>; params?: Record<string, string>} = {},
): Promise<{status: number; body: unknown; error?: unknown}> {
  const result: {status: number; body: unknown; error?: unknown} = {status: 200, body: undefined};
  let done: () => void;
  const finished = new Promise<void>(resolve => (done = resolve));
  const res = {
    locals: {auth: {type: 'jwt', userId: 'user-1', projectId: 'proj-1'}},
    status(code: number) {
      result.status = code;
      return this;
    },
    json(payload: unknown) {
      result.body = payload;
      done();
      return this;
    },
  } as unknown as Response;
  const req = {query, params, body: {}, headers: {}} as unknown as Request;
  handler(req, res, (error?: unknown) => {
    result.error = error;
    done();
  });
  await finished;
  return result;
}

describe('Date and cursor query param validation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('GET /activity (Activity.getActivities)', () => {
    it('rejects invalid startDate with ValidationError', async () => {
      const spy = vi.spyOn(ActivityService, 'getActivities').mockResolvedValue({data: [], hasMore: false} as never);
      const controller = new Activity() as unknown as Record<string, Handler>;

      const res = await call(controller.getActivities!, {query: {startDate: 'not-a-date'}});

      expect(res.error).toBeInstanceOf(ValidationError);
      expect((res.error as ValidationError).code).toBe(422);
      expect((res.error as ValidationError).errors).toEqual(
        expect.arrayContaining([expect.objectContaining({field: 'startDate', code: 'invalid_date'})]),
      );
      expect(spy).not.toHaveBeenCalled();
    });

    it('rejects invalid endDate with ValidationError', async () => {
      const spy = vi.spyOn(ActivityService, 'getActivities').mockResolvedValue({data: [], hasMore: false} as never);
      const controller = new Activity() as unknown as Record<string, Handler>;

      const res = await call(controller.getActivities!, {query: {endDate: 'invalid'}});

      expect(res.error).toBeInstanceOf(ValidationError);
      expect((res.error as ValidationError).errors).toEqual(
        expect.arrayContaining([expect.objectContaining({field: 'endDate', code: 'invalid_date'})]),
      );
      expect(spy).not.toHaveBeenCalled();
    });

    it('rejects malformed cursor with ValidationError', async () => {
      const spy = vi.spyOn(ActivityService, 'getActivities').mockResolvedValue({data: [], hasMore: false} as never);
      const controller = new Activity() as unknown as Record<string, Handler>;

      const res = await call(controller.getActivities!, {query: {cursor: 'badts_id123'}});

      expect(res.error).toBeInstanceOf(ValidationError);
      expect((res.error as ValidationError).errors).toEqual(
        expect.arrayContaining([expect.objectContaining({field: 'cursor', code: 'invalid_cursor'})]),
      );
      expect(spy).not.toHaveBeenCalled();
    });

    it('passes valid startDate, endDate, and cursor to ActivityService.getActivities', async () => {
      const spy = vi.spyOn(ActivityService, 'getActivities').mockResolvedValue({data: [], hasMore: false} as never);
      const controller = new Activity() as unknown as Record<string, Handler>;
      const start = '2026-01-01T00:00:00.000Z';
      const end = '2026-01-31T23:59:59.000Z';
      const cursor = '1767225600000_evt_1';

      const res = await call(controller.getActivities!, {query: {startDate: start, endDate: end, cursor}});

      expect(res.error).toBeUndefined();
      expect(res.status).toBe(200);
      expect(spy).toHaveBeenCalledWith('proj-1', 50, cursor, undefined, undefined, new Date(start), new Date(end));
    });
  });

  describe('GET /activity/stats (Activity.getStats)', () => {
    it('rejects invalid startDate and endDate with ValidationError', async () => {
      const spy = vi.spyOn(ActivityService, 'getStats').mockResolvedValue({} as never);
      const controller = new Activity() as unknown as Record<string, Handler>;

      const res = await call(controller.getStats!, {query: {startDate: 'bogus', endDate: 'also-bogus'}});

      expect(res.error).toBeInstanceOf(ValidationError);
      expect((res.error as ValidationError).errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({field: 'startDate', code: 'invalid_date'}),
          expect.objectContaining({field: 'endDate', code: 'invalid_date'}),
        ]),
      );
      expect(spy).not.toHaveBeenCalled();
    });

    it('passes valid dates to ActivityService.getStats', async () => {
      const spy = vi.spyOn(ActivityService, 'getStats').mockResolvedValue({} as never);
      const controller = new Activity() as unknown as Record<string, Handler>;
      const start = '2026-01-01T00:00:00.000Z';
      const end = '2026-01-15T00:00:00.000Z';

      const res = await call(controller.getStats!, {query: {startDate: start, endDate: end}});

      expect(res.error).toBeUndefined();
      expect(res.status).toBe(200);
      expect(spy).toHaveBeenCalledWith('proj-1', new Date(start), new Date(end));
    });
  });

  describe('GET /events/stats (Events.stats)', () => {
    it('rejects invalid startDate and endDate with ValidationError', async () => {
      const spy = vi.spyOn(EventService, 'getEventStats').mockResolvedValue({} as never);
      const controller = new Events() as unknown as Record<string, Handler>;

      const res = await call(controller.stats!, {query: {startDate: 'nope', endDate: 'bad'}});

      expect(res.error).toBeInstanceOf(ValidationError);
      expect((res.error as ValidationError).errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({field: 'startDate', code: 'invalid_date'}),
          expect.objectContaining({field: 'endDate', code: 'invalid_date'}),
        ]),
      );
      expect(spy).not.toHaveBeenCalled();
    });

    it('passes valid dates to EventService.getEventStats', async () => {
      const spy = vi.spyOn(EventService, 'getEventStats').mockResolvedValue({} as never);
      const controller = new Events() as unknown as Record<string, Handler>;
      const start = '2026-02-01T00:00:00.000Z';
      const end = '2026-02-10T00:00:00.000Z';

      const res = await call(controller.stats!, {query: {startDate: start, endDate: end}});

      expect(res.error).toBeUndefined();
      expect(res.status).toBe(200);
      expect(spy).toHaveBeenCalledWith('proj-1', new Date(start), new Date(end));
    });
  });
});
