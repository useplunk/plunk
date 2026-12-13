import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

import type {NextFunction, Request, Response} from 'express';
import {beforeEach, describe, expect, it} from 'vitest';
import {ActionSchemas} from '@plunk/shared';
import {factories, getPrismaClient} from '../../../../../test/helpers';
import {ErrorCode, HttpException, NotFound, ValidationError} from '../../exceptions/index.js';
import {Actions} from '../../controllers/Actions.js';
import {Events} from '../../controllers/Events.js';
import {EmailService} from '../../services/EmailService.js';

describe('Actions API Integration Tests', () => {
  let projectId: string;
  const prisma = getPrismaClient();

  beforeEach(async () => {
    const {project} = await factories.createUserWithProject();
    projectId = project.id;
  });

  /** Runs a track route for the project; resolves with the error it passed on, if any. */
  function track(body: Record<string, unknown>, controller: Actions | Events = new Actions()) {
    let done: (error: unknown) => void = () => {};
    const res = {
      locals: {auth: {type: 'apiKey', projectId}},
      status() {
        return this;
      },
      json() {
        done(undefined);
        return this;
      },
    } as unknown as Response;
    return new Promise<ValidationError | undefined>(resolve => {
      done = error => resolve(error as ValidationError | undefined);
      void controller.track({body} as Request, res, done as NextFunction);
    });
  }

  describe('Validation Error Handling', () => {
    it('should validate email format in requests', () => {
      const result = ActionSchemas.send.safeParse({
        to: 'not-an-email',
        subject: 'Test',
        body: 'Test',
      });

      expect(result.success).toBe(false);
    });

    it('should validate required fields for /v1/send', () => {
      const result = ActionSchemas.send.safeParse({});

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors.some(e => e.path.includes('to'))).toBe(true);
      }
    });

    it('should validate subject and body required when no template', () => {
      const result = ActionSchemas.send.safeParse({
        to: 'test@example.com',
        from: 'test@example.com',
        // Missing subject, body, and template
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors.some(e => e.message.includes('template'))).toBe(true);
      }
    });

    it('should validate required fields for /v1/track', () => {
      const result = ActionSchemas.track.safeParse({
        email: 'test@example.com',
        // Missing event name
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors.some(e => e.path.includes('event'))).toBe(true);
      }
    });

    it('should accept from as string (backward compatible)', () => {
      const result = ActionSchemas.send.safeParse({
        to: 'test@example.com',
        subject: 'Test',
        body: 'Test',
        from: 'sender@example.com',
      });

      expect(result.success).toBe(true);
    });

    it('should accept from as object with name and email', () => {
      const result = ActionSchemas.send.safeParse({
        to: 'test@example.com',
        subject: 'Test',
        body: 'Test',
        from: {
          name: 'John Doe',
          email: 'sender@example.com',
        },
      });

      expect(result.success).toBe(true);
    });

    it('should accept from as object with only email', () => {
      const result = ActionSchemas.send.safeParse({
        to: 'test@example.com',
        subject: 'Test',
        body: 'Test',
        from: {
          email: 'sender@example.com',
        },
      });

      expect(result.success).toBe(true);
    });

    it('should reject from object with invalid email', () => {
      const result = ActionSchemas.send.safeParse({
        to: 'test@example.com',
        subject: 'Test',
        body: 'Test',
        from: {
          name: 'John Doe',
          email: 'not-an-email',
        },
      });

      expect(result.success).toBe(false);
    });

    it('should reject from object missing email field', () => {
      const result = ActionSchemas.send.safeParse({
        to: 'test@example.com',
        subject: 'Test',
        body: 'Test',
        from: {
          name: 'John Doe',
        },
      });

      expect(result.success).toBe(false);
    });

    it('should accept to as string (backward compatible)', () => {
      const result = ActionSchemas.send.safeParse({
        to: 'test@example.com',
        from: 'test@example.com',
        subject: 'Test',
        body: 'Test',
      });

      expect(result.success).toBe(true);
    });

    it('should accept to as object with name and email', () => {
      const result = ActionSchemas.send.safeParse({
        to: {
          name: 'Jane Doe',
          email: 'test@example.com',
        },
        from: 'test@example.com',
        subject: 'Test',
        body: 'Test',
      });

      expect(result.success).toBe(true);
    });

    it('should accept to as object with only email', () => {
      const result = ActionSchemas.send.safeParse({
        to: {
          email: 'test@example.com',
        },
        from: 'test@example.com',
        subject: 'Test',
        body: 'Test',
      });

      expect(result.success).toBe(true);
    });

    it('should accept to as array of strings', () => {
      const result = ActionSchemas.send.safeParse({
        to: ['test1@example.com', 'test2@example.com'],
        from: 'test@example.com',
        subject: 'Test',
        body: 'Test',
      });

      expect(result.success).toBe(true);
    });

    it('should accept to as array of objects with name and email', () => {
      const result = ActionSchemas.send.safeParse({
        to: [
          {name: 'Jane Doe', email: 'test1@example.com'},
          {name: 'John Smith', email: 'test2@example.com'},
        ],
        from: 'test@example.com',
        subject: 'Test',
        body: 'Test',
      });

      expect(result.success).toBe(true);
    });

    it('should accept to as mixed array of strings and objects', () => {
      const result = ActionSchemas.send.safeParse({
        to: ['test1@example.com', {name: 'John Smith', email: 'test2@example.com'}],
        from: 'test@example.com',
        subject: 'Test',
        body: 'Test',
      });

      expect(result.success).toBe(true);
    });

    it('should reject to object with invalid email', () => {
      const result = ActionSchemas.send.safeParse({
        to: {
          name: 'Jane Doe',
          email: 'not-an-email',
        },
        subject: 'Test',
        body: 'Test',
      });

      expect(result.success).toBe(false);
    });

    it('should reject to object missing email field', () => {
      const result = ActionSchemas.send.safeParse({
        to: {
          name: 'Jane Doe',
        },
        subject: 'Test',
        body: 'Test',
      });

      expect(result.success).toBe(false);
    });
  });

  describe('NotFound', () => {
    it('names the resource and id in a NotFound', () => {
      const error = new NotFound('Template', 'abc-123');

      expect(error.code).toBe(404);
      expect(error.message).toContain('Template');
      expect(error.message).toContain('abc-123');
      expect(error.errorCode).toBe(ErrorCode.TEMPLATE_NOT_FOUND);
      expect(error.details).toEqual({resource: 'Template', id: 'abc-123'});
    });

    it('gives each resource its own not-found code', () => {
      const testCases = [
        {resource: 'contact', expectedCode: ErrorCode.CONTACT_NOT_FOUND},
        {resource: 'template', expectedCode: ErrorCode.TEMPLATE_NOT_FOUND},
        {resource: 'campaign', expectedCode: ErrorCode.CAMPAIGN_NOT_FOUND},
        {resource: 'workflow', expectedCode: ErrorCode.WORKFLOW_NOT_FOUND},
        {resource: 'unknown', expectedCode: ErrorCode.RESOURCE_NOT_FOUND},
      ];

      for (const {resource, expectedCode} of testCases) {
        const error = new NotFound(resource);
        expect(error.errorCode).toBe(expectedCode);
      }
    });
  });

  describe('Error contract', () => {
    it('gives an error thrown without a code the general code for its status', () => {
      expect(new HttpException(400, 'x').errorCode).toBe(ErrorCode.BAD_REQUEST);
      expect(new HttpException(401, 'x').errorCode).toBe(ErrorCode.UNAUTHORIZED);
      expect(new HttpException(403, 'x').errorCode).toBe(ErrorCode.FORBIDDEN);
      expect(new HttpException(404, 'x').errorCode).toBe(ErrorCode.RESOURCE_NOT_FOUND);
      expect(new HttpException(409, 'x').errorCode).toBe(ErrorCode.CONFLICT);
      expect(new HttpException(429, 'x').errorCode).toBe(ErrorCode.RATE_LIMIT_EXCEEDED);
      expect(new HttpException(500, 'x').errorCode).toBe(ErrorCode.INTERNAL_SERVER_ERROR);
    });

    it('documents every error code on the errors page, and no others', () => {
      const page = readFileSync(
        fileURLToPath(new URL('../../../../wiki/content/docs/api-reference/errors.mdx', import.meta.url)),
        'utf8',
      );
      const documented = [...page.matchAll(/^\| `([A-Z_]+)` \| \d{3} \|/gm)].map(m => m[1]).sort();

      expect(documented).toEqual(Object.values(ErrorCode).sort());
    });
  });

  describe('Reserved event names', () => {
    it.each([
      'email.sent',
      'contact.unsubscribed',
      'segment.vip.entry',
    ])('refuses %s, which only Plunk itself records, on both track routes', async event => {
      const errors = [
        await track({event, email: 'ada@example.com'}),
        await track({name: event}, new Events()),
      ];

      for (const error of errors) {
        expect(error).toBeInstanceOf(ValidationError);
        expect(error?.errors[0]?.code).toBe('reserved_event');
      }
      expect(await prisma.event.count({where: {projectId}})).toBe(0);
    });

    it.each(['contact.created', 'segment.vip.updated', 'signup', 'emails.sent', 'order.completed'])(
      'records %s',
      async event => {
        expect(await track({event, email: 'ada@example.com'})).toBeUndefined();
        expect(await prisma.event.count({where: {projectId, name: event}})).toBe(1);
      },
    );
  });

  describe('Subscription Status Preservation', () => {
    describe('/v1/send', () => {
      it('leaves a subscribed contact subscribed', async () => {
        const contact = await factories.createContact({
          projectId,
          subscribed: true,
          email: 'subscribed@example.com',
        });

        expect(contact.subscribed).toBe(true);

        // Send transactional email without specifying subscribed field
        await EmailService.enqueue({
          kind: 'transactional',
          projectId,
          contactId: contact.id,
          subject: 'Test',
          body: 'Test',
          from: 'test@example.com',
        });

        const updatedContact = await prisma.contact.findUnique({
          where: {id: contact.id},
        });

        expect(updatedContact?.subscribed).toBe(true);
      });

      it('leaves an unsubscribed contact unsubscribed', async () => {
        const contact = await factories.createContact({
          projectId,
          subscribed: false,
          email: 'unsubscribed@example.com',
        });

        expect(contact.subscribed).toBe(false);

        // Send transactional email without specifying subscribed field
        await EmailService.enqueue({
          kind: 'transactional',
          projectId,
          contactId: contact.id,
          subject: 'Test',
          body: 'Test',
          from: 'test@example.com',
        });

        // Verify subscription status unchanged (should still be false)
        const updatedContact = await prisma.contact.findUnique({
          where: {id: contact.id},
        });

        expect(updatedContact?.subscribed).toBe(false);
      });
    });

    describe('/v1/track', () => {
      it.each([true, false])('leaves a contact subscribed=%s as it was', async subscribed => {
        const contact = await factories.createContact({
          projectId,
          subscribed,
          email: `track-${subscribed}@example.com`,
        });

        expect(await track({event: 'signup', email: contact.email})).toBeUndefined();

        expect((await prisma.contact.findUniqueOrThrow({where: {id: contact.id}})).subscribed).toBe(subscribed);
      });

      it('creates a new contact as subscribed', async () => {
        expect(await track({event: 'signup', email: 'new-track-contact@example.com'})).toBeUndefined();

        const contact = await prisma.contact.findFirstOrThrow({
          where: {projectId, email: 'new-track-contact@example.com'},
        });
        expect(contact.subscribed).toBe(true);
      });
    });
  });
});
