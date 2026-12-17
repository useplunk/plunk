import crypto from 'node:crypto';

import signale from 'signale';

import {getAwsAccountId} from './SESService.js';

/**
 * AWS hosts SNS is served from: the standard partition (amazonaws.com), the European Sovereign
 * Cloud (amazonaws.eu) and China (amazonaws.com.cn). One rule for the signing certificate and the
 * subscription URL, so a region that works for one works for the other.
 */
const SNS_HOST_RE = /^sns\.[a-z0-9-]+\.amazonaws\.(com|eu|com\.cn)$/;

const signingCertCache = new Map<string, string>();

/** Whether a URL is HTTPS on an SNS host, the only place a cert or confirmation may be fetched from. */
function isSnsUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && SNS_HOST_RE.test(url.hostname);
  } catch {
    return false;
  }
}

async function fetchSigningCert(certUrl: string): Promise<string> {
  const cached = signingCertCache.get(certUrl);
  if (cached) return cached;

  const response = await fetch(certUrl);
  if (!response.ok) throw new Error(`Failed to fetch SNS signing cert: ${response.statusText}`);

  const pem = await response.text();
  signingCertCache.set(certUrl, pem);
  return pem;
}

function stringToSign(message: Record<string, string>): string {
  const fields =
    message['Type'] === 'Notification'
      ? ['Message', 'MessageId', 'Subject', 'Timestamp', 'TopicArn', 'Type']
      : ['Message', 'MessageId', 'SubscribeURL', 'Timestamp', 'Token', 'TopicArn', 'Type'];

  return fields
    .filter(key => message[key] !== undefined)
    .map(key => `${key}\n${message[key]}\n`)
    .join('');
}

/**
 * The account id in an SNS topic ARN (`arn:aws:sns:<region>:<account>:<topic>`), or
 * undefined when the value is not an SNS topic ARN.
 */
export function snsTopicAccountId(topicArn: unknown): string | undefined {
  if (typeof topicArn !== 'string') return undefined;

  const [prefix, , service, , account, topic] = topicArn.split(':');
  if (prefix !== 'arn' || service !== 'sns' || !account || !topic) return undefined;

  return account;
}

/** The SNS message envelope SES events arrive in: who sent it, and the subscription handshake. */
export class SnsService {
  /**
   * Verify an AWS SNS message signature. Returns false if the cert URL is
   * untrusted, or the signature doesn't match.
   */
  public static async verifySignature(body: Record<string, string>): Promise<boolean> {
    try {
      const certUrl = body['SigningCertURL'];
      const signature = body['Signature'];

      if (!certUrl || !signature) {
        signale.warn('[SNS] Missing SigningCertURL or Signature');
        return false;
      }

      if (!isSnsUrl(certUrl)) {
        signale.warn(`[SNS] Untrusted SigningCertURL: ${certUrl}`);
        return false;
      }

      const pem = await fetchSigningCert(certUrl);
      const algorithm = body['SignatureVersion'] === '2' ? 'RSA-SHA256' : 'RSA-SHA1';

      const verifier = crypto.createVerify(algorithm);
      verifier.update(stringToSign(body), 'utf8');
      return verifier.verify(pem, signature, 'base64');
    } catch (err) {
      signale.error('[SNS] Signature verification error:', err);
      return false;
    }
  }

  /**
   * Whether a verified SNS message comes from a topic in the AWS account Plunk sends
   * from. A valid signature only proves AWS delivered the message: anyone can create
   * a topic in their own account, subscribe this webhook to it and publish SES-shaped
   * events. `TopicArn` is part of the signed payload, so its account can be trusted.
   *
   * Returns 'unknown' when the account lookup fails, so the caller can ask SNS to
   * retry instead of accepting or permanently dropping the message.
   */
  public static async topicOrigin(topicArn: unknown): Promise<'own' | 'foreign' | 'unknown'> {
    const topicAccount = snsTopicAccountId(topicArn);
    if (!topicAccount) return 'foreign';

    try {
      return topicAccount === (await getAwsAccountId()) ? 'own' : 'foreign';
    } catch (error) {
      signale.error('[SNS] Could not look up the AWS account to check the topic against:', error);
      return 'unknown';
    }
  }

  /**
   * Confirm a subscription by visiting its SubscribeURL. Only an SNS URL is fetched, so the
   * webhook cannot be used to make this server request an arbitrary address.
   * @returns 'invalid' for a URL that is not SNS's, otherwise whether SNS accepted it
   */
  public static async confirmSubscription(subscribeUrl: unknown): Promise<'confirmed' | 'failed' | 'invalid'> {
    if (!isSnsUrl(subscribeUrl)) {
      signale.warn('[SNS] SubscriptionConfirmation rejected: SubscribeURL is not an SNS URL');
      return 'invalid';
    }

    try {
      const response = await fetch(subscribeUrl);
      if (response.ok) {
        signale.success('[SNS] Subscription confirmed');
        return 'confirmed';
      }
      signale.error('[SNS] Failed to confirm subscription:', response.statusText);
    } catch (error) {
      signale.error('[SNS] Error confirming subscription:', error);
    }
    return 'failed';
  }
}
