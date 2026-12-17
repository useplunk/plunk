import type {ProjectSecurityEvent} from '@plunk/email';
import {ProjectSecurityNoticeEmail, sendPlatformEmail} from '@plunk/email';
import * as React from 'react';
import signale from 'signale';

import {DASHBOARD_URI, LANDING_URI} from '../app/constants.js';
import {prisma} from '../database/prisma.js';
import {NtfyService} from './NtfyService.js';

const SUBJECTS: Record<ProjectSecurityEvent, string> = {
  'api-key-created': 'A new API key was created',
  'api-key-rolled': 'An API key was rolled',
  'api-key-revoked': 'An API key was revoked',
  'api-keys-expiring': 'API keys in your project expire soon',
  'member-added': 'A member was added to your project',
};

export interface SecurityNotice {
  event: ProjectSecurityEvent;
  actorEmail?: string;
  subject?: string;
  expiring?: {name: string; expiresOn: string}[];
}

/**
 * Tells a project's owners and admins about changes to who or what can access it (API keys, team
 * members), by email and ntfy. Never throws: a failed notice must not undo the change.
 */
export class SecurityNoticeService {
  public static async notifyAdmins(projectId: string, notice: SecurityNotice): Promise<void> {
    try {
      const project = await prisma.project.findUnique({
        where: {id: projectId},
        select: {
          name: true,
          members: {where: {role: {in: ['OWNER', 'ADMIN']}}, select: {user: {select: {email: true}}}},
        },
      });

      if (!project) {
        return;
      }

      const element = React.createElement(ProjectSecurityNoticeEmail, {
        ...notice,
        projectName: project.name,
        settingsUrl: `${DASHBOARD_URI}/settings?tab=${notice.event === 'member-added' ? 'team' : 'general'}`,
        landingUrl: LANDING_URI,
      });

      await Promise.all(project.members.map(m => sendPlatformEmail(m.user.email, SUBJECTS[notice.event], element)));

      await NtfyService.notifyProjectSecurityChange(project.name, projectId, notice.event, notice.actorEmail, notice.subject);
    } catch (error) {
      signale.error('[SECURITY-NOTICE] Failed to notify project admins:', error);
    }
  }
}
