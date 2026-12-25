import {randomBytes} from 'node:crypto';

import type {AuthMethod, User} from '@plunk/db';
import {TERMS_VERSION} from '@plunk/shared';
import type {ProjectWithRole} from '@plunk/types';
import bcrypt from 'bcrypt';

import {DISABLE_SIGNUPS, PLUNK_ENABLED, STRIPE_ENABLED, TOKEN_EXPIRY_SECONDS} from '../app/constants.js';
import {prisma} from '../database/prisma.js';
import {redis, wrapRedis} from '../database/redis.js';
import {BadRequest, ConflictError, HttpException} from '../exceptions/index.js';

import {Keys} from './keys.js';
import {NtfyService} from './NtfyService.js';

/** A user as cached and handed around: never with the password hash. */
export type AccountUser = Omit<User, 'password'>;

/** Single-use links sent by email. */
export type AccountTokenKind = 'emailVerification' | 'passwordReset';

const TOKEN_KEYS: Record<AccountTokenKind, (token: string) => string> = {
  emailVerification: token => Keys.User.emailVerificationToken(token),
  passwordReset: token => Keys.User.passwordResetToken(token),
};

const OAUTH_PROVIDER_NAMES: Record<Exclude<AuthMethod, 'PASSWORD'>, 'GitHub' | 'Google' | 'Authentik'> = {
  GITHUB_OAUTH: 'GitHub',
  GOOGLE_OAUTH: 'Google',
  AUTHENTIK_OAUTH: 'Authentik',
};

/**
 * Accounts: lookups, passwords, the links sent to confirm an address or reset a password, and
 * account creation for every sign-up path.
 */
export class UserService {
  /** Emails are compared without case everywhere; new accounts store them lowercased. */
  public static normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  /**
   * The inbox an address delivers to. Gmail ignores dots and anything after a + in the local part,
   * and googlemail.com is the same service, so all spellings of one Gmail inbox map to one value.
   * Google Workspace addresses on a custom domain do treat dots as significant, so only gmail.com
   * and googlemail.com are folded. gmailInboxTaken applies the same rule in SQL.
   */
  public static canonicalEmail(email: string): string {
    const normalized = this.normalizeEmail(email);
    const at = normalized.lastIndexOf('@');
    const domain = normalized.slice(at + 1);

    if (at === -1 || (domain !== 'gmail.com' && domain !== 'googlemail.com')) {
      return normalized;
    }

    const local = normalized.slice(0, at).split('+')[0]!.replaceAll('.', '');
    return `${local}@gmail.com`;
  }

  /**
   * Whether another spelling of this Gmail inbox already has an account, so one inbox cannot open
   * many accounts that each pass email verification. Scans the Gmail rows only; signups are rare
   * enough that this needs no index.
   */
  private static async gmailInboxTaken(email: string): Promise<boolean> {
    const canonical = this.canonicalEmail(email);

    if (!canonical.endsWith('@gmail.com')) {
      return false;
    }

    const rows = await prisma.$queryRaw<{id: string}[]>`
      SELECT "id" FROM "users"
       WHERE (lower("email") LIKE '%@gmail.com' OR lower("email") LIKE '%@googlemail.com')
         AND replace(split_part(split_part(lower("email"), '@', 1), '+', 1), '.', '') || '@gmail.com' = ${canonical}
       LIMIT 1`;

    return rows.length > 0;
  }

  public static async id(id: string): Promise<AccountUser | null> {
    return wrapRedis(Keys.User.id(id), () => prisma.user.findUnique({where: {id}, omit: {password: true}}));
  }

  /**
   * Matches one address without case. Not `equals`: Prisma runs an insensitive `equals` as ILIKE
   * without escaping, so a `_` in the address would match any character and find another account.
   * An insensitive `in` compares LOWER("email") instead.
   */
  private static emailIs(email: string) {
    return {in: [email], mode: 'insensitive' as const};
  }

  public static async email(email: string): Promise<AccountUser | null> {
    if (!email) {
      return null;
    }

    return wrapRedis(Keys.User.email(this.normalizeEmail(email)), () =>
      prisma.user.findFirst({where: {email: this.emailIs(email)}, omit: {password: true}}),
    );
  }

  /** Drop the cached copies of a user, after any change to it. */
  public static async invalidate(user: {id: string; email: string}): Promise<void> {
    await redis.del(Keys.User.id(user.id), Keys.User.email(this.normalizeEmail(user.email)));
  }

  /**
   * A password account with its hash, read from the database so a password changed a moment ago
   * is the one checked. Null for an account that signs in with a provider or never set a password.
   */
  public static async withPassword(where: {id: string} | {email: string}) {
    const user = await prisma.user.findFirst({
      where: 'id' in where ? {id: where.id} : {email: this.emailIs(where.email)},
    });

    if (!user) {
      return undefined;
    }

    return user.type === 'PASSWORD' && user.password ? {...user, password: user.password} : null;
  }

  public static async verifyPassword(user: {password: string}, password: string): Promise<boolean> {
    return bcrypt.compare(password, user.password);
  }

  public static async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, 10);
  }

  public static async setPassword(user: {id: string; email: string}, password: string): Promise<void> {
    await prisma.user.update({where: {id: user.id}, data: {password: await this.hashPassword(password)}});
    await this.invalidate(user);
  }

  /**
   * Create an account. A password account confirms its address by email when this instance can
   * send one; a provider has already confirmed it.
   * @throws 403 when signups are disabled, 409 when the address already has an account
   */
  public static async create(
    account:
      | {email: string; type: 'PASSWORD'; password: string}
      | {email: string; type: Exclude<AuthMethod, 'PASSWORD'>},
  ): Promise<AccountUser> {
    if (DISABLE_SIGNUPS) {
      throw new HttpException(403, 'New user signups are currently disabled');
    }

    if ((await this.email(account.email)) || (await this.gmailInboxTaken(account.email))) {
      throw new ConflictError('That email is already associated with another user');
    }

    const user = await prisma.user.create({
      data: {
        email: this.normalizeEmail(account.email),
        type: account.type,
        password: account.type === 'PASSWORD' ? await this.hashPassword(account.password) : undefined,
        emailVerified: account.type === 'PASSWORD' ? !PLUNK_ENABLED : true,
        // Signup shows the Terms and DPA line only on the hosted service (billing enabled)
        ...(STRIPE_ENABLED && {termsAcceptedAt: new Date(), termsVersion: TERMS_VERSION}),
      },
      omit: {password: true},
    });

    if (account.type === 'PASSWORD') {
      await NtfyService.notifyUserSignup(user.email, user.id);
    } else {
      await NtfyService.notifyUserOAuthSignup(user.email, user.id, OAUTH_PROVIDER_NAMES[account.type]);
    }

    return user;
  }

  /** A single-use token for a link sent to the user, valid for TOKEN_EXPIRY_SECONDS. */
  public static async issueToken(kind: AccountTokenKind, user: {id: string; email: string}): Promise<string> {
    const token = randomBytes(32).toString('hex');
    await redis.setex(
      TOKEN_KEYS[kind](token),
      TOKEN_EXPIRY_SECONDS,
      JSON.stringify({userId: user.id, email: user.email, createdAt: Date.now()}),
    );
    return token;
  }

  /**
   * Use up a token: read and delete it in one transaction, so two requests cannot both use it.
   * @throws BadRequest when it is unknown, expired or already used
   */
  public static async consumeToken(kind: AccountTokenKind, token: string): Promise<{userId: string}> {
    const key = TOKEN_KEYS[kind](token);
    const results = await redis.multi().get(key).del(key).exec();
    const data = results?.[0]?.[1];

    if (typeof data !== 'string') {
      throw new BadRequest(
        kind === 'passwordReset' ? 'Invalid or expired reset token' : 'Invalid or expired verification token',
      );
    }

    return {userId: (JSON.parse(data) as {userId: string}).userId};
  }

  /**
   * The projects this user belongs to, each carrying the user's role in it.
   *
   * The role rides along on the membership rows we already read, so the account
   * page can show it without a per-project members lookup.
   */
  public static async projects(userId: string): Promise<ProjectWithRole[]> {
    const memberships = await prisma.user.findUnique({where: {id: userId}}).memberships({
      include: {
        project: true,
      },
    });

    return memberships ? memberships.map(({project, role}) => ({...project, role})) : [];
  }
}
