import type {NextFunction, Request, Response} from 'express';
import {afterEach, describe, expect, it, vi} from 'vitest';

import {ActivityService} from '../../services/ActivityService.js';
import {CampaignService} from '../../services/CampaignService.js';
import {ContactService} from '../../services/ContactService.js';
import {EventService} from '../../services/EventService.js';
import {SegmentService} from '../../services/SegmentService.js';
import {TemplateService} from '../../services/TemplateService.js';
import {WorkflowService} from '../../services/WorkflowService.js';
import {Activity} from '../Activity.js';
import {Campaigns} from '../Campaigns.js';
import {Contacts} from '../Contacts.js';
import {Events} from '../Events.js';
import {Segments} from '../Segments.js';
import {Templates} from '../Templates.js';
import {Workflows} from '../Workflows.js';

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

describe('Controller pagination lower-bound clamping', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('clamps negative page and pageSize in Campaigns.list', async () => {
    const spy = vi.spyOn(CampaignService, 'list').mockResolvedValue({data: [], total: 0} as never);
    const controller = new Campaigns() as unknown as Record<string, Handler>;

    const res = await call(controller.list!, {query: {page: '-1', pageSize: '-5'}});

    expect(res.error).toBeUndefined();
    expect(spy).toHaveBeenCalledWith(
      'proj-1',
      expect.objectContaining({page: 1, pageSize: 1}),
    );
  });

  it('clamps negative limit in Campaigns.recipients', async () => {
    const spy = vi.spyOn(CampaignService, 'listRecipients').mockResolvedValue({data: []} as never);
    const controller = new Campaigns() as unknown as Record<string, Handler>;

    const res = await call(controller.recipients!, {
      params: {id: '00000000-0000-4000-8000-000000000001'},
      query: {limit: '-10'},
    });

    expect(res.error).toBeUndefined();
    expect(spy).toHaveBeenCalledWith(
      'proj-1',
      '00000000-0000-4000-8000-000000000001',
      'bounced',
      expect.objectContaining({limit: 1}),
    );
  });

  it('clamps negative page and pageSize in Templates.list', async () => {
    const spy = vi.spyOn(TemplateService, 'list').mockResolvedValue({data: []} as never);
    const controller = new Templates() as unknown as Record<string, Handler>;

    const res = await call(controller.list!, {query: {page: '-1', pageSize: '-20'}});

    expect(res.error).toBeUndefined();
    expect(spy).toHaveBeenCalledWith('proj-1', 1, 1, undefined, undefined, expect.any(Object));
  });

  it('clamps negative page and pageSize in Workflows.list and listExecutions', async () => {
    const listSpy = vi.spyOn(WorkflowService, 'list').mockResolvedValue({data: []} as never);
    const execSpy = vi.spyOn(WorkflowService, 'listExecutions').mockResolvedValue({data: []} as never);
    const controller = new Workflows() as unknown as Record<string, Handler>;

    const res1 = await call(controller.list!, {query: {page: '-2', pageSize: '-10'}});
    expect(res1.error).toBeUndefined();
    expect(listSpy).toHaveBeenCalledWith('proj-1', 1, 1, undefined, expect.any(Object), undefined);

    const res2 = await call(controller.listExecutions!, {
      params: {id: 'wf-1'},
      query: {page: '-3', pageSize: '-5'},
    });
    expect(res2.error).toBeUndefined();
    expect(execSpy).toHaveBeenCalledWith('proj-1', 'wf-1', 1, 1, undefined);
  });

  it('clamps negative page and pageSize in Segments.getContacts', async () => {
    const spy = vi.spyOn(SegmentService, 'getContacts').mockResolvedValue({data: []} as never);
    const controller = new Segments() as unknown as Record<string, Handler>;

    const res = await call(controller.getContacts!, {
      params: {id: 'seg-1'},
      query: {page: '-1', pageSize: '-15'},
    });

    expect(res.error).toBeUndefined();
    expect(spy).toHaveBeenCalledWith('proj-1', 'seg-1', 1, 1);
  });

  it('clamps negative limit in Contacts.list and getFieldValues', async () => {
    const listSpy = vi.spyOn(ContactService, 'list').mockResolvedValue({data: []} as never);
    const valuesSpy = vi.spyOn(ContactService, 'getUniqueFieldValues').mockResolvedValue([] as never);
    const controller = new Contacts() as unknown as Record<string, Handler>;

    const res1 = await call(controller.list!, {query: {limit: '-10'}});
    expect(res1.error).toBeUndefined();
    expect(listSpy).toHaveBeenCalledWith('proj-1', 1, undefined, undefined, expect.any(Object));

    const res2 = await call(controller.getFieldValues!, {
      params: {field: 'email'},
      query: {limit: '-25'},
    });
    expect(res2.error).toBeUndefined();
    expect(valuesSpy).toHaveBeenCalledWith('proj-1', 'email', 1);
  });

  it('clamps negative limit in Events.list and getContactEvents', async () => {
    const listSpy = vi.spyOn(EventService, 'getProjectEvents').mockResolvedValue([] as never);
    const contactSpy = vi.spyOn(EventService, 'getContactEvents').mockResolvedValue([] as never);
    const controller = new Events() as unknown as Record<string, Handler>;

    const res1 = await call(controller.list!, {query: {limit: '-50'}});
    expect(res1.error).toBeUndefined();
    expect(listSpy).toHaveBeenCalledWith('proj-1', undefined, 1);

    const res2 = await call(controller.getContactEvents!, {
      params: {contactId: 'contact-1'},
      query: {limit: '-5'},
    });
    expect(res2.error).toBeUndefined();
    expect(contactSpy).toHaveBeenCalledWith('proj-1', 'contact-1', 1);
  });

  it('clamps negative limit, minutes, and daysAhead in Activity endpoints', async () => {
    const actSpy = vi.spyOn(ActivityService, 'getActivities').mockResolvedValue({data: []} as never);
    const countSpy = vi.spyOn(ActivityService, 'getRecentActivityCount').mockResolvedValue(0 as never);
    const upcomingSpy = vi.spyOn(ActivityService, 'getUpcomingActivities').mockResolvedValue([] as never);
    const controller = new Activity() as unknown as Record<string, Handler>;

    const res1 = await call(controller.getActivities!, {query: {limit: '-10'}});
    expect(res1.error).toBeUndefined();
    expect(actSpy).toHaveBeenCalledWith('proj-1', 1, undefined, undefined, undefined, undefined, undefined);

    const res2 = await call(controller.getRecentCount!, {query: {minutes: '-5'}});
    expect(res2.error).toBeUndefined();
    expect(countSpy).toHaveBeenCalledWith('proj-1', 1);

    const res3 = await call(controller.getUpcoming!, {query: {limit: '-10', daysAhead: '-7'}});
    expect(res3.error).toBeUndefined();
    expect(upcomingSpy).toHaveBeenCalledWith('proj-1', 1, 1);
  });
});
