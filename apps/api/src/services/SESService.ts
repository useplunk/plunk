import {SES} from '@aws-sdk/client-ses';
import {STS} from '@aws-sdk/client-sts';
import signale from 'signale';

import {
  AWS_SES_ACCESS_KEY_ID,
  AWS_SES_REGION,
  AWS_SES_SECRET_ACCESS_KEY,
  MAIL_FROM_SUBDOMAIN,
  SES_CONFIGURATION_SET,
  SES_CONFIGURATION_SET_NO_TRACKING,
  TRACKING_TOGGLE_ENABLED,
} from '../app/constants.js';
import {
  encodeHeaderValue,
  encodeQuotedPrintable,
  formatFilenameParameter,
  formatMailbox,
  htmlToPlainText,
} from '../utils/mime.js';

export const ses = new SES({
  apiVersion: '2010-12-01',
  region: AWS_SES_REGION,
  credentials: {
    accessKeyId: AWS_SES_ACCESS_KEY_ID,
    secretAccessKey: AWS_SES_SECRET_ACCESS_KEY,
  },
});

/**
 * AWS STS Client, used only to look up the account the SES credentials belong to
 */
const sts = new STS({
  region: AWS_SES_REGION,
  credentials: {
    accessKeyId: AWS_SES_ACCESS_KEY_ID,
    secretAccessKey: AWS_SES_SECRET_ACCESS_KEY,
  },
});

let awsAccountId: Promise<string> | undefined;

/**
 * The AWS account the SES credentials belong to. GetCallerIdentity needs no IAM
 * permission, so this works with any policy. Looked up once and cached; a failed
 * lookup is not cached, so the next call tries again.
 */
export const getAwsAccountId = (): Promise<string> => {
  awsAccountId ??= sts
    .getCallerIdentity({})
    .then(identity => {
      if (!identity.Account) {
        throw new Error('GetCallerIdentity returned no account');
      }
      return identity.Account;
    })
    .catch((error: unknown) => {
      awsAccountId = undefined;
      throw error;
    });

  return awsAccountId;
};

interface SendRawEmailParams {
  from: {
    name: string;
    email: string;
  };
  to: string[] | {name?: string; email: string}[];
  content: {
    subject: string;
    html: string;
    /**
     * Plain-text alternative. Derived from `html` when omitted, which is the normal
     * path — this exists so a caller that already has a hand-written text version can
     * supply it instead of taking the conversion.
     */
    text?: string;
  };
  reply?: string;
  headers?: Record<string, string> | null;
  attachments?:
    | {
        filename: string;
        content: string; // Base64 encoded
        contentType: string;
        contentId?: string;
        disposition?: 'attachment' | 'inline';
      }[]
    | null;
  tracking?: boolean;
  /**
   * Tags the message with its project. SES echoes message tags back in `mail.tags` on every
   * event notification, so a bounce or complaint can still be charged to the project after
   * the email row is gone -- deleting contacts or resetting a project cascades their emails.
   * Only metered sends pass this: a bounce carrying the tag is counted against the project.
   */
  projectId?: string;
}

/** Message tag that carries the sending project; read back by the SES event webhook. */
export const SES_PROJECT_TAG = 'plunk-project';

/**
 * Break base64 content into fixed-width lines to comply with RFC 5322's line limit.
 *
 * Base64 is a fixed alphabet with no significant whitespace, so it can be split at any
 * offset. Text and HTML parts do not go through here — they are quoted-printable
 * encoded, which breaks lines with soft breaks the recipient's client removes.
 */
function breakLongLines(input: string, maxLineLength: number): string {
  const result = [];
  for (let i = 0; i < input.length; i += maxLineLength) {
    result.push(input.substring(i, i + maxLineLength));
  }
  return result.join('\n');
}

/**
 * Send a raw email via AWS SES with full MIME formatting
 */
export async function sendRawEmail({
  from,
  to,
  content,
  reply,
  headers,
  attachments,
  tracking = true,
  projectId,
}: SendRawEmailParams): Promise<{messageId: string}> {
  // The API schema already refuses these, but attachments are stored and sent later by the
  // worker, so rows written before that check (or by another caller) are checked here too.
  for (const attachment of attachments ?? []) {
    if ([attachment.filename, attachment.contentType, attachment.contentId ?? ''].some(v => /[\r\n]/.test(v))) {
      throw new Error('Attachment header fields cannot contain line breaks');
    }
  }

  const altBoundary = `----=_AltPart_${Math.random().toString(36).substring(2)}`;
  const mixedBoundary = attachments?.some(a => (a.disposition ?? 'attachment') === 'attachment')
    ? `----=_MixedPart_${Math.random().toString(36).substring(2)}`
    : null;
  const relatedBoundary = attachments?.some(a => a.disposition === 'inline')
    ? `----=_RelatedPart_${Math.random().toString(36).substring(2)}`
    : null;

  const toHeader = to
    .map(recipient => (typeof recipient === 'string' ? recipient : formatMailbox(recipient.name, recipient.email)))
    .join(',\n ');

  // Extract just email addresses for Destinations (SES requirement)
  const destinations = to.map(recipient => (typeof recipient === 'string' ? recipient : recipient.email));

  let rootContentType = `multipart/alternative; boundary="${altBoundary}"`;
  if (mixedBoundary) {
    rootContentType = `multipart/mixed; boundary="${mixedBoundary}"`;
  } else if (relatedBoundary) {
    rootContentType = `multipart/related; boundary="${relatedBoundary}"`;
  }

  // Serialize the caller-provided headers (built by buildEmailHeaders), filtering
  // out empties so we never emit a blank line inside the header section.
  // Per RFC 5322 §2.1, a blank line terminates the header section, so any blank
  // line here would push subsequent headers (notably List-Unsubscribe) into the body.
  const extraHeaderLines = headers ? Object.entries(headers).map(([key, value]) => `${key}: ${value}`) : [];
  const extraHeaders = extraHeaderLines.length > 0 ? `\n${extraHeaderLines.join('\n')}` : '';

  let rawMessage = `From: ${formatMailbox(from.name, from.email)}
To: ${toHeader}
Reply-To: ${reply || from.email}
Subject: ${encodeHeaderValue(content.subject, 'Subject: '.length)}
MIME-Version: 1.0
Content-Type: ${rootContentType}${extraHeaders}

`;

  if (mixedBoundary) {
    rawMessage += `--${mixedBoundary}\n`;
    if (relatedBoundary) {
      rawMessage += `Content-Type: multipart/related; boundary="${relatedBoundary}"\n\n`;
      rawMessage += `--${relatedBoundary}\n`;
    }
  } else if (relatedBoundary) {
    rawMessage += `--${relatedBoundary}\n`;
  }

  // If we are nested, we need to specify that this next part is the alternative container
  if (mixedBoundary || relatedBoundary) {
    rawMessage += `Content-Type: multipart/alternative; boundary="${altBoundary}"\n\n`;
  }

  // The plain-text alternative comes first: `multipart/alternative` is ordered
  // least-rich to most-rich (RFC 2046 §5.1.4), and clients render the last part they
  // can display. Emitting these the other way round would show plain text to everyone.
  //
  // Skipped entirely when the conversion yields nothing (an image-only email, say).
  // An empty text part is worse than no text part: it is the exact shape of the
  // filter-evasion message the spam rules are looking for.
  const plainText = content.text ?? htmlToPlainText(content.html);
  if (plainText.trim().length > 0) {
    rawMessage += `--${altBoundary}
Content-Type: text/plain; charset=utf-8
Content-Transfer-Encoding: quoted-printable

${encodeQuotedPrintable(plainText)}
`;
  }

  // The alternative part content (always contains HTML)
  rawMessage += `--${altBoundary}
Content-Type: text/html; charset=utf-8
Content-Transfer-Encoding: quoted-printable

${encodeQuotedPrintable(content.html)}
--${altBoundary}--
`;

  // Add inline attachments to the related container
  if (relatedBoundary) {
    const inlineAttachments = attachments?.filter(a => a.disposition === 'inline') ?? [];
    for (const attachment of inlineAttachments) {
      rawMessage += `\n--${relatedBoundary}
Content-Type: ${attachment.contentType}
Content-Transfer-Encoding: base64
Content-ID: <${attachment.contentId || attachment.filename}>
Content-Disposition: inline;
 ${formatFilenameParameter(attachment.filename)}

${breakLongLines(attachment.content, 76)}`;
    }
    rawMessage += `\n--${relatedBoundary}--`;
  }

  // Add regular attachments to the mixed container
  if (mixedBoundary) {
    const regularAttachments = attachments?.filter(a => (a.disposition ?? 'attachment') === 'attachment') ?? [];
    for (const attachment of regularAttachments) {
      rawMessage += `\n--${mixedBoundary}
Content-Type: ${attachment.contentType}
Content-Transfer-Encoding: base64
Content-Disposition: attachment;
 ${formatFilenameParameter(attachment.filename)}

${breakLongLines(attachment.content, 76)}`;
    }
    rawMessage += `\n--${mixedBoundary}--`;
  }

  const configurationSetName =
    TRACKING_TOGGLE_ENABLED && !tracking ? SES_CONFIGURATION_SET_NO_TRACKING : SES_CONFIGURATION_SET;

  const response = await ses.sendRawEmail({
    Destinations: destinations,
    ConfigurationSetName: configurationSetName,
    RawMessage: {
      Data: new TextEncoder().encode(rawMessage),
    },
    // The address alone: the display name travels in the From header above, and Source
    // only names the sending identity and where bounces go.
    Source: from.email,
    ...(projectId && {Tags: [{Name: SES_PROJECT_TAG, Value: projectId}]}),
  });

  if (!response.MessageId) {
    throw new Error('Could not send email');
  }

  return {messageId: response.MessageId};
}

/**
 * Get verification attributes for multiple domain identities
 */
export const getIdentities = async (domains: string[]): Promise<{domain: string; status: string}[]> => {
  const res = await ses.getIdentityVerificationAttributes({
    Identities: domains,
  });

  const parsedResult = Object.entries(res.VerificationAttributes ?? {});
  return parsedResult.map(obj => {
    return {domain: obj[0], status: obj[1].VerificationStatus ?? 'NotStarted'};
  });
};

/**
 * Verify a domain and get DKIM tokens for DNS configuration
 */
export const verifyDomain = async (domain: string): Promise<string[]> => {
  const DKIM = await ses.verifyDomainDkim({Domain: domain});

  // Set custom MAIL FROM domain. The subdomain defaults to `plunk` and can be
  // overridden via the MAIL_FROM_SUBDOMAIN env var — useful when `plunk.<domain>`
  // is already in use for something else (e.g., a CNAME to a CDN), since the
  // MAIL FROM subdomain needs MX + TXT records that conflict with a CNAME.
  await ses.setIdentityMailFromDomain({
    Identity: domain,
    MailFromDomain: `${MAIL_FROM_SUBDOMAIN}.${domain}`,
  });

  return DKIM.DkimTokens ?? [];
};

export const getDomainVerificationAttributes = async (domain: string) => {
  const attributes = await ses.getIdentityDkimAttributes({
    Identities: [domain],
  });

  const parsedAttributes = Object.entries(attributes.DkimAttributes ?? {});

  if (parsedAttributes.length === 0) {
    return {
      domain,
      tokens: [],
      status: 'NotStarted',
    };
  }

  const firstAttribute = parsedAttributes[0];
  if (!firstAttribute) {
    return {
      domain,
      tokens: [],
      status: 'NotStarted',
    };
  }

  return {
    domain: firstAttribute[0],
    tokens: firstAttribute[1].DkimTokens ?? [],
    status: firstAttribute[1].DkimVerificationStatus ?? 'NotStarted',
  };
};

/**
 * DKIM and custom MAIL FROM status for up to 100 domains in two SES calls. A domain SES doesn't
 * know is absent from the result.
 */
export const getDomainAuthentication = async (
  domains: string[],
): Promise<Map<string, {dkim: string; mailFrom: string | null}>> => {
  const result = new Map<string, {dkim: string; mailFrom: string | null}>();
  if (domains.length === 0) return result;

  const [dkim, mailFrom] = await Promise.all([
    ses.getIdentityDkimAttributes({Identities: domains}),
    ses.getIdentityMailFromDomainAttributes({Identities: domains}),
  ]);

  for (const [domain, attributes] of Object.entries(dkim.DkimAttributes ?? {})) {
    const mailFromAttributes = mailFrom.MailFromDomainAttributes?.[domain];
    result.set(domain, {
      dkim: attributes.DkimVerificationStatus ?? 'NotStarted',
      // A MAIL FROM domain that was never set has no status at all.
      mailFrom: mailFromAttributes?.MailFromDomain ? (mailFromAttributes.MailFromDomainStatus ?? 'Pending') : null,
    });
  }

  return result;
};

/**
 * Disable bounce/complaint forwarding for a verified domain
 */
export const disableFeedbackForwarding = async (domain: string): Promise<void> => {
  await ses.setIdentityFeedbackForwardingEnabled({
    Identity: domain,
    ForwardingEnabled: false,
  });
};

export const deleteIdentity = async (domain: string): Promise<void> => {
  await ses.deleteIdentity({Identity: domain});
};

/**
 * Check at startup that the configuration sets Plunk sends through exist in SES.
 * A missing set otherwise only shows up as a failed send, with an AWS error that
 * doesn't name the env var. The no-tracking set is only checked when it was
 * configured explicitly, since that is the only case in which it is used.
 * Never throws: a failed check is logged and the API keeps starting.
 */
export const verifyConfigurationSets = async (): Promise<void> => {
  const sets: {envVar: string; name: string}[] = [{envVar: 'SES_CONFIGURATION_SET', name: SES_CONFIGURATION_SET}];
  if (TRACKING_TOGGLE_ENABLED) {
    sets.push({envVar: 'SES_CONFIGURATION_SET_NO_TRACKING', name: SES_CONFIGURATION_SET_NO_TRACKING});
  }

  for (const {envVar, name} of sets) {
    try {
      await ses.describeConfigurationSet({ConfigurationSetName: name});
    } catch (error) {
      const errorName = error instanceof Error ? error.name : undefined;

      if (errorName === 'ConfigurationSetDoesNotExistException') {
        signale.error(
          `[SES] Configuration set "${name}" from ${envVar} does not exist in ${AWS_SES_REGION}. Emails sent through it will fail until it is created or ${envVar} is corrected.`,
        );
      } else if (errorName === 'AccessDenied' || errorName === 'AccessDeniedException') {
        // Older IAM policies predate this check, so a missing permission is not a misconfiguration
        signale.info('[SES] Skipped configuration set check: grant ses:DescribeConfigurationSet to enable it');
        return;
      } else {
        signale.warn(`[SES] Could not verify configuration set "${name}" from ${envVar}:`, error);
      }
    }
  }
};

/**
 * Get AWS SES account sending quota and rate limit
 * @returns MaxSendRate (emails per second) or null if the call fails
 */
export const getSendingQuota = async (): Promise<{
  maxSendRate: number;
  max24HourSend: number;
  sentLast24Hours: number;
} | null> => {
  try {
    const quota = await ses.getSendQuota({});

    return {
      maxSendRate: quota.MaxSendRate ?? 14, // Default to sandbox limit if not provided
      max24HourSend: quota.Max24HourSend ?? 200, // Default sandbox daily limit
      sentLast24Hours: quota.SentLast24Hours ?? 0,
    };
  } catch (error) {
    signale.error('[SES] Failed to fetch sending quota:', error);
    return null;
  }
};
