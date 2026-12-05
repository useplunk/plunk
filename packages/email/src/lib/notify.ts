import {render} from '@react-email/components';
import type {ReactElement} from 'react';
import {sendEmail} from './send';

/**
 * Platform notification emails need both PLUNK_API_KEY and PLUNK_FROM_ADDRESS.
 */
export function isPlatformEmailEnabled(): boolean {
  return !!process.env.PLUNK_API_KEY && !!process.env.PLUNK_FROM_ADDRESS;
}

/**
 * Send a platform notification email. A no-op when platform email is not configured.
 */
export async function sendPlatformEmail(to: string, subject: string, template: ReactElement): Promise<void> {
  if (!isPlatformEmailEnabled()) {
    return;
  }

  try {
    const html = await render(template);

    await sendEmail({
      to,
      from: process.env.PLUNK_FROM_ADDRESS as string,
      subject,
      body: html,
    });
  } catch (error) {
    // Log error but don't throw - notifications should not break the main flow
    console.error('[Platform Email] Failed to send notification:', error);
  }
}
