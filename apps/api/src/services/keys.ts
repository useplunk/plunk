export const Keys = {
  User: {
    id(id: string): string {
      return `account:id:${id}`;
    },
    email(email: string): string {
      return `account:${email}`;
    },
    emailVerificationToken(token: string): string {
      return `auth:email_verification:${token}`;
    },
    passwordResetToken(token: string): string {
      return `auth:password_reset:${token}`;
    },
    emailVerificationRateLimit(userId: string): string {
      return `auth:email_verification_rate:${userId}`;
    },
    passwordResetRateLimit(email: string): string {
      return `auth:password_reset_rate:${email}`;
    },
    passwordChangeRateLimit(userId: string): string {
      return `auth:password_change_rate:${userId}`;
    },
    /** A login that passed the password and still owes a second factor. Hash of userId and attempts. */
    mfaChallenge(challenge: string): string {
      return `auth:mfa_challenge:${challenge}`;
    },
    /** A passkey prompt waiting for its answer: what was asked, and for whom. */
    passkeyChallenge(challenge: string): string {
      return `auth:passkey_challenge:${challenge}`;
    },
    /** Failed second-factor attempts per user, across every login challenge and settings action. */
    mfaAttempts(userId: string): string {
      return `auth:mfa_attempts:${userId}`;
    },
  },
  RateLimit: {
    /** Per-project token bucket for an API endpoint group. See middleware/rateLimit.ts. */
    bucket(name: string, projectId: string): string {
      return `ratelimit:${name}:${projectId}`;
    },
  },
  Domain: {
    id(id: string): string {
      return `domain:id:${id}`;
    },
    project(projectId: string): string {
      return `domain:project:${projectId}`;
    },
    /** DKIM, MAIL FROM and DMARC status of every domain in a project. */
    authentication(projectId: string): string {
      return `domain:authentication:${projectId}`;
    },
    /** The DNS zone the domain is in, and its nameservers. */
    zone(domainId: string): string {
      return `domain:zone:${domainId}`;
    },
    /** Which of the domain's records are in DNS. */
    dnsRecords(domainId: string): string {
      return `domain:dns_records:${domainId}`;
    },
    /** Set while the domain has to wait before asking SES again by itself. */
    sesConfirmation(domainId: string): string {
      return `domain:ses_confirmation:${domainId}`;
    },
    /** Held by whoever last looked up identities at SES, until the next lookup is allowed. */
    identityLookup(): string {
      return 'domain:identity_lookup';
    },
    verifiedEmail(domainId: string): string {
      return `domain:verified_email:${domainId}`;
    },
    unverifiedEmail(domainId: string, year: number, month: string): string {
      return `domain:unverified_email:${domainId}:${year}-${month}`;
    },
  },
  Billing: {
    usage(projectId: string, sourceType: string, year: number, month: string): string {
      return `billing:usage:${projectId}:${sourceType}:${year}-${month}`;
    },
    warningEmail(projectId: string, sourceType: string, year: number, month: string): string {
      return `billing:warning_email:${projectId}:${sourceType}:${year}-${month}`;
    },
    limitEmail(projectId: string, sourceType: string, year: number, month: string): string {
      return `billing:limit_email:${projectId}:${sourceType}:${year}-${month}`;
    },
    /**
     * Emails actually sent this month, incremented at send and never decremented. The usage
     * count above is recomputed from Email rows, which deleting contacts or resetting the
     * project removes; this is the floor that deletion cannot lower.
     */
    sent(projectId: string, sourceType: string, year: number, month: string): string {
      return `billing:sent:${projectId}:${sourceType}:${year}-${month}`;
    },
  },
  Security: {
    rates(projectId: string): string {
      return `security:${projectId}:rates`;
    },
    deliverability(projectId: string): string {
      return `security:${projectId}:deliverability`;
    },
    /**
     * Hash of `sent`, `bounces` and `complaints` for one project in one clock hour (`hour` is
     * epoch hours). Survives deletion of the Email rows the rates are otherwise counted from.
     */
    counters(projectId: string, hour: number): string {
      return `security:${projectId}:counters:${hour}`;
    },
    /** The project's busiest UTC day in the 60 days before today, cached for the content check's trust assessment. */
    historyDailyMax(projectId: string): string {
      return `security:${projectId}:history-daily-max`;
    },
    /**
     * Capped list (newest first) of confirmed verdicts that would have disabled an established
     * project had PHISHING_DISABLE_ESTABLISHED been on. Read by the backoffice; mirrored there.
     */
    phishingShadow(): string {
      return 'phishing:shadow';
    },
    /** Set once a bounce or complaint for this SES message has been counted, so SNS redeliveries are not. */
    suppressionCounted(messageId: string, metric: string): string {
      return `security:counted:${metric}:${messageId}`;
    },
  },
  Activity: {
    stats(projectId: string, startTime: number | string, endTime: number | string): string {
      return `activity:stats:${projectId}:${startTime}:${endTime}`;
    },
    // Under the stats prefix, so ActivityService.invalidateStatsCache clears it too
    emailStats(projectId: string, startTime: number | string, endTime: number | string): string {
      return `activity:stats:${projectId}:emails:${startTime}:${endTime}`;
    },
    recentCount(projectId: string, minutes: number): string {
      return `activity:recent-count:${projectId}:${minutes}`;
    },
  },
  Analytics: {
    query(projectId: string, kind: string, params: string): string {
      return `analytics:${kind}:${projectId}:${params}`;
    },
  },
  Workflow: {
    /** The project's enabled event triggers, as `{id, eventName}`. Rename on a shape change: old entries outlive a deploy. */
    enabled(projectId: string): string {
      return `workflows:triggers:${projectId}`;
    },
  },
  Membership: {
    access(userId: string, projectId: string): string {
      return `membership:access:${userId}:${projectId}`;
    },
    admin(userId: string, projectId: string): string {
      return `membership:admin:${userId}:${projectId}`;
    },
    full(userId: string, projectId: string): string {
      return `membership:full:${userId}:${projectId}`;
    },
    owner(projectId: string): string {
      return `membership:owner:${projectId}`;
    },
  },
  Campaign: {
    /**
     * Emails sent so far in an in-flight campaign.
     *
     * Held in Redis rather than incremented on the campaign row: the send path runs
     * once per recipient at a concurrency derived from the SES quota, and every one
     * of those writes would contend for the same row and leave a dead tuple behind.
     * `Campaign.sentCount` is written once, when the send finalizes.
     */
    sentProgress(campaignId: string): string {
      return `campaign:sent_progress:${campaignId}`;
    },

    /** The part of `sentProgress` that went out without tracking; same lifetime. */
    untrackedProgress(campaignId: string): string {
      return `campaign:untracked_progress:${campaignId}`;
    },

    /**
     * Set of campaigns whose materialized counters are behind their email rows.
     *
     * One set for the whole install rather than a key per campaign: the sweep needs to
     * find the campaigns that changed without scanning the keyspace, and SADD of an id
     * that is already a member is free. Membership is the only state -- what changed and
     * how much is re-derived by counting the emails, so a duplicate add costs nothing and
     * a lost one is corrected by the next event on that campaign.
     */
    statsDirty(): string {
      return 'campaign:stats_dirty';
    },
  },
  Contact: {
    /**
     * Sorted set of the `Contact.data` keys a project uses, scored by when each was first
     * seen. Contact writes add to it, so a new field is offered immediately; the background
     * scan prunes keys no contact carries any more. See ContactFieldService.
     */
    fieldKeys(projectId: string): string {
      return `contact:field_keys:${projectId}`;
    },

    /** Coverage and type per data key, as measured by the last background scan. */
    fieldStats(projectId: string): string {
      return `contact:field_stats:${projectId}`;
    },
  },
  Project: {
    id(id: string): string {
      return `project:id:${id}`;
    },
    public(key: string): string {
      return `project:public:${key}`;
    },
  },
  Mcp: {
    /** Requests by one AI app connection in the current minute. */
    requests(connectionId: string): string {
      return `mcp:requests:${connectionId}`;
    },
    /** Client registrations from one address in the current hour. */
    registrations(ip: string): string {
      return `mcp:registrations:${ip}`;
    },
    /** Projects created through AI apps by one user in the current day. */
    projectsCreated(userId: string): string {
      return `mcp:projects_created:${userId}`;
    },
    /** Set for 5 minutes after lastUsedAt is written, so it is written at most that often. */
    used(connectionId: string): string {
      return `mcp:used:${connectionId}`;
    },
  },
  ApiKey: {
    /** What authentication needs about a secret key, by the key's sha256. Never the plaintext key. */
    hash(hash: string): string {
      return `apikey:${hash}`;
    },
    /** Set for 5 minutes after lastUsedAt is written, so it is written at most that often. */
    used(id: string): string {
      return `apikey:used:${id}`;
    },
    /** A dashboard session that recently answered a second-factor prompt, by sha256 of its token. */
    stepUp(sessionHash: string): string {
      return `stepup:${sessionHash}`;
    },
  },
} as const;
