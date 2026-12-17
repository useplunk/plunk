import {beforeEach, describe, expect, it} from 'vitest';
import {factories} from '../../../../../test/helpers';
import {ContactService} from '../ContactService';
import {EventService} from '../EventService';
import {WorkflowService} from '../WorkflowService';

describe('WorkflowService.getAvailableFields', () => {
  let projectId: string;

  beforeEach(async () => {
    const {project} = await factories.createUserWithProject();
    projectId = project.id;
  });

  describe('fields a workflow can use', () => {
    it('lists custom contact fields and event fields', async () => {
      // Through the service: custom fields are registered by contact writes
      const contact = await ContactService.create(projectId, {
        email: 'john@example.com',
        data: {
          firstName: 'John',
          lastName: 'Doe',
          plan: 'premium',
        },
      });

      // Create email events with data
      await EventService.trackEvent(projectId, 'email.opened', contact.id, undefined, {
        subject: 'Welcome',
        from: 'hello@example.com',
        openedAt: new Date().toISOString(),
        isFirstOpen: true,
      });

      const responseBody = await WorkflowService.getAvailableFields(projectId);

      expect(responseBody.fields).toBeInstanceOf(Array);
      expect(responseBody.count).toBeGreaterThan(0);

      // Should include standard contact fields
      expect(responseBody.fields).toContain('contact.email');
      expect(responseBody.fields).toContain('contact.subscribed');

      // Should include custom contact data fields
      expect(responseBody.fields).toContain('contact.data.firstName');
      expect(responseBody.fields).toContain('contact.data.lastName');
      expect(responseBody.fields).toContain('contact.data.plan');

      // Should include event fields
      expect(responseBody.fields).toContain('event.subject');
      expect(responseBody.fields).toContain('event.from');
      expect(responseBody.fields).toContain('event.openedAt');
      expect(responseBody.fields).toContain('event.isFirstOpen');
    });

    it("lists only the named event's fields", async () => {
      const contact = await factories.createContact({projectId});

      await EventService.trackEvent(projectId, 'email.opened', contact.id, undefined, {
        subject: 'Test',
        openedAt: new Date().toISOString(),
        isFirstOpen: true,
      });

      await EventService.trackEvent(projectId, 'email.clicked', contact.id, undefined, {
        subject: 'Test',
        link: 'https://example.com',
        clickedAt: new Date().toISOString(),
      });

      const responseBody = await WorkflowService.getAvailableFields(projectId, 'email.opened');

      // Should include email.opened fields
      expect(responseBody.fields).toContain('event.subject');
      expect(responseBody.fields).toContain('event.openedAt');
      expect(responseBody.fields).toContain('event.isFirstOpen');

      // Should NOT include email.clicked fields
      expect(responseBody.fields).not.toContain('event.link');
      expect(responseBody.fields).not.toContain('event.clickedAt');
    });

    it('lists fields in sorted order', async () => {
      const contact = await factories.createContact({
        projectId,
        data: {
          zebra: 'last',
          apple: 'first',
        },
      });

      await EventService.trackEvent(projectId, 'test.event', contact.id, undefined, {
        zoo: 'value',
        aardvark: 'value',
      });

      const responseBody = await WorkflowService.getAvailableFields(projectId);

      const fields = responseBody.fields as string[];

      // Verify fields are sorted
      const sortedFields = [...fields].sort();
      expect(fields).toEqual(sortedFields);
    });

    it('lists no event fields before any event is tracked', async () => {
      const responseBody = await WorkflowService.getAvailableFields(projectId);

      // Should still have contact fields
      expect(responseBody.fields).toContain('contact.email');
      expect(responseBody.fields).toContain('contact.subscribed');

      // But no event fields
      const eventFields = responseBody.fields.filter((f: string) => f.startsWith('event.'));
      expect(eventFields).toHaveLength(0);
    });

    it("never lists another project's fields", async () => {
      // Create another project with events
      const {project: otherProject} = await factories.createUserWithProject();
      const otherContact = await factories.createContact({projectId: otherProject.id});

      await EventService.trackEvent(otherProject.id, 'other.event', otherContact.id, undefined, {
        secretField: 'secret value',
      });

      const responseBody = await WorkflowService.getAvailableFields(projectId);

      // Should not include fields from other project
      expect(responseBody.fields).not.toContain('event.secretField');
    });
  });
});
