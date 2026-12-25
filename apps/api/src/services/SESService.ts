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
import {redis} from '../database/redis.js';
import {buildRawMessage, type RawMessageParams} from '../utils/mime.js';

import {Keys} from './keys.js';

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

/** Message tag that carries the sending project; read back by the SES event webhook. */
export const SES_PROJECT_TAG = 'plunk-project';

export interface SendRawParams {
  /** A message from `buildRawMessage` */
  raw: string;
  /** The sending identity and where bounces go: the address alone, the name is in the From header */
  source: string;
  destination: string;
  tracking?: boolean;
  /**
   * Tags the message with its project. SES echoes message tags back in `mail.tags` on every
   * event notification, so a bounce or complaint can still be charged to the project after
   * the email row is gone -- deleting contacts or resetting a project cascades their emails.
   * Only metered sends pass this: a bounce carrying the tag is counted against the project.
   */
  projectId?: string;
}

export interface SendRawResult {
  messageId: string;
  /** Whether SES was told to track it, which can differ from what was asked */
  tracked: boolean;
}

/** Hand a built message to SES */
export async function sendRaw({
  raw,
  source,
  destination,
  tracking = true,
  projectId,
}: SendRawParams): Promise<SendRawResult> {
  // Without a no-tracking configuration set every email is tracked, whatever was asked for
  const tracked = tracking || !TRACKING_TOGGLE_ENABLED;

  const response = await ses.sendRawEmail({
    Destinations: [destination],
    ConfigurationSetName: tracked ? SES_CONFIGURATION_SET : SES_CONFIGURATION_SET_NO_TRACKING,
    RawMessage: {Data: new TextEncoder().encode(raw)},
    Source: source,
    ...(projectId && {Tags: [{Name: SES_PROJECT_TAG, Value: projectId}]}),
  });

  if (!response.MessageId) {
    throw new Error('Could not send email');
  }

  return {messageId: response.MessageId, tracked};
}

/** Build and send in one step, for a send that has no email row (a campaign test) */
export async function sendRawEmail(
  params: RawMessageParams & Pick<SendRawParams, 'tracking' | 'projectId'>,
): Promise<{messageId: string}> {
  return sendRaw({
    raw: buildRawMessage(params),
    source: params.from.email,
    destination: params.to.email,
    tracking: params.tracking,
    projectId: params.projectId,
  });
}

/**
 * SES throttles GetIdentityVerificationAttributes at one request per second per account, and a
 * throttled lookup ends the sweep.
 */
export const IDENTITY_LOOKUP_INTERVAL_MS = 1100;

/** Waits until no lookup, by any process, started less than the interval ago. */
async function identityLookupTurn(): Promise<void> {
  while (!(await redis.set(Keys.Domain.identityLookup(), '1', 'PX', IDENTITY_LOOKUP_INTERVAL_MS, 'NX'))) {
    // Random, so the sweep's many lookups don't always win from a single one
    await new Promise(resolve => setTimeout(resolve, 50 + Math.random() * 100));
  }
}

/**
 * Get verification attributes for multiple domain identities. Waits for its turn at SES.
 */
export const getIdentities = async (domains: string[]): Promise<{domain: string; status: string}[]> => {
  await identityLookupTurn();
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
