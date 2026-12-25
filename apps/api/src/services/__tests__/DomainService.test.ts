import {Resolver} from 'node:dns/promises';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {factories, getPrismaClient} from '../../../../../test/helpers';
import {DomainService} from '../DomainService.js';
import {prisma as appPrisma} from '../../database/prisma.js';
import {HttpException} from '../../exceptions/index.js';
import {MembershipService} from '../MembershipService.js';
import * as SESService from '../SESService.js';

describe('DomainService', () => {
  const prisma = getPrismaClient();

  beforeEach(() => {
    // Mock SES service calls to avoid AWS API calls
    vi.spyOn(SESService, 'verifyDomain').mockResolvedValue(['token1', 'token2', 'token3']);
    vi.spyOn(SESService, 'getDomainVerificationAttributes').mockResolvedValue({
      status: 'Success',
      tokens: ['token1', 'token2', 'token3'],
    });
    vi.spyOn(SESService, 'getIdentities').mockImplementation(async domains =>
      domains.map(domain => ({domain, status: 'Success'})),
    );
    // DomainService swallows failures from these two, so an unmocked call is invisible
    // in the results while still hitting AWS on every run — and for anyone whose .env
    // holds real credentials it would mutate a live SES account.
    vi.spyOn(SESService, 'deleteIdentity').mockResolvedValue(undefined);
    vi.spyOn(SESService, 'disableFeedbackForwarding').mockResolvedValue(undefined);
  });

  describe('addDomain', () => {
    it('should add a domain and initiate verification', async () => {
      const {project} = await factories.createUserWithProject();
      const domain = 'example.com';

      const result = await DomainService.addDomain(project.id, domain);

      expect(result.domain).toBe(domain);
      expect(result.projectId).toBe(project.id);
      expect(result.verified).toBe(false);
      expect(result.dkimTokens).toEqual(['token1', 'token2', 'token3']);
      expect(SESService.verifyDomain).toHaveBeenCalledWith(domain);
    });

  });

  describe('checkDomainOwnership', () => {
    it('should return exists: false for non-existent domain', async () => {
      const result = await DomainService.checkDomainOwnership('non-existent.com', 'user-id');

      expect(result).toEqual({exists: false});
    });

    it('should return project info when domain exists', async () => {
      const {user, project} = await factories.createUserWithProject();

      await DomainService.addDomain(project.id, 'existing.com');

      const result = await DomainService.checkDomainOwnership('existing.com', user.id);

      expect(result.exists).toBe(true);
      expect(result.projectId).toBe(project.id);
      expect(result.projectName).toBe(project.name);
      expect(result.isMember).toBe(true);
    });

    it('should indicate isMember: false when user is not a member', async () => {
      const {project: project1} = await factories.createUserWithProject();
      const {user: user2} = await factories.createUserWithProject();

      await DomainService.addDomain(project1.id, 'restricted.com');

      const result = await DomainService.checkDomainOwnership('restricted.com', user2.id);

      expect(result.exists).toBe(true);
      expect(result.isMember).toBe(false);
    });

    it('should indicate isMember: true when user is a member', async () => {
      const {project} = await factories.createUserWithProject();
      const user2 = await factories.createUser();

      await prisma.membership.create({
        data: {
          userId: user2.id,
          projectId: project.id,
          role: 'MEMBER',
        },
      });

      await DomainService.addDomain(project.id, 'team-domain.com');

      const result = await DomainService.checkDomainOwnership('team-domain.com', user2.id);

      expect(result.exists).toBe(true);
      expect(result.isMember).toBe(true);
    });
  });

  describe('verifyEmailDomain', () => {
    it('should throw error for invalid email format', async () => {
      const {project} = await factories.createUserWithProject();

      await expect(DomainService.verifyEmailDomain('invalid-email', project.id)).rejects.toThrow(HttpException);

      await expect(DomainService.verifyEmailDomain('invalid-email', project.id)).rejects.toThrow(
        /invalid email format/i,
      );
    });

    it('should throw error when domain is not registered', async () => {
      const {project} = await factories.createUserWithProject();

      await expect(DomainService.verifyEmailDomain('sender@unregistered.com', project.id)).rejects.toThrow(
        HttpException,
      );

      await expect(DomainService.verifyEmailDomain('sender@unregistered.com', project.id)).rejects.toThrow(
        /not registered/i,
      );
    });

    it('should throw error when domain belongs to different project', async () => {
      const {project: project1} = await factories.createUserWithProject();
      const {project: project2} = await factories.createUserWithProject();

      const domain = await DomainService.addDomain(project1.id, 'project1.com');
      await prisma.domain.update({
        where: {id: domain.id},
        data: {verified: true},
      });

      await expect(DomainService.verifyEmailDomain('sender@project1.com', project2.id)).rejects.toThrow(HttpException);

      // Scoped lookup: project2 is told the domain isn't registered with it, nothing about project1
      await expect(DomainService.verifyEmailDomain('sender@project1.com', project2.id)).rejects.toThrow(
        /not registered in this project/i,
      );
    });

    it('should throw error when domain is not verified', async () => {
      const {project} = await factories.createUserWithProject();

      await DomainService.addDomain(project.id, 'unverified.com');

      await expect(DomainService.verifyEmailDomain('sender@unverified.com', project.id)).rejects.toThrow(HttpException);

      await expect(DomainService.verifyEmailDomain('sender@unverified.com', project.id)).rejects.toThrow(
        /not verified/i,
      );
    });

    it('should return domain when all checks pass', async () => {
      const {project} = await factories.createUserWithProject();

      const domain = await DomainService.addDomain(project.id, 'verified.com');
      await prisma.domain.update({
        where: {id: domain.id},
        data: {verified: true},
      });

      const result = await DomainService.verifyEmailDomain('sender@verified.com', project.id);

      expect(result.domain).toBe('verified.com');
      expect(result.verified).toBe(true);
      expect(result.projectId).toBe(project.id);
    });

    it('should extract domain correctly from various email formats', async () => {
      const {project} = await factories.createUserWithProject();

      const domain = await DomainService.addDomain(project.id, 'example.com');
      await prisma.domain.update({
        where: {id: domain.id},
        data: {verified: true},
      });

      // Test various email formats
      const result1 = await DomainService.verifyEmailDomain('user@example.com', project.id);
      const result2 = await DomainService.verifyEmailDomain('admin@example.com', project.id);
      const result3 = await DomainService.verifyEmailDomain('support+tag@example.com', project.id);

      expect(result1.domain).toBe('example.com');
      expect(result2.domain).toBe('example.com');
      expect(result3.domain).toBe('example.com');
    });
  });

  describe('id', () => {
    it('should return domain by id', async () => {
      const {project} = await factories.createUserWithProject();

      const domain = await DomainService.addDomain(project.id, 'test.com');
      const result = await DomainService.id(domain.id);

      expect(result).not.toBeNull();
      expect(result?.id).toBe(domain.id);
      expect(result?.domain).toBe('test.com');
    });

    it('should return null for non-existent id', async () => {
      const result = await DomainService.id('00000000-0000-0000-0000-000000000000');

      expect(result).toBeNull();
    });
  });

  describe('getProjectDomains', () => {
    it('should return all domains for a project', async () => {
      const {project} = await factories.createUserWithProject();

      await DomainService.addDomain(project.id, 'domain1.com');
      await DomainService.addDomain(project.id, 'domain2.com');

      const domains = await DomainService.getProjectDomains(project.id);

      expect(domains).toHaveLength(2);
      expect(domains.map(d => d.domain).sort()).toEqual(['domain1.com', 'domain2.com']);
    });

    it('should return domains ordered by creation date (newest first)', async () => {
      const {project} = await factories.createUserWithProject();

      // Add domains with slight delay to ensure different timestamps
      const domain1 = await DomainService.addDomain(project.id, 'first.com');
      await new Promise(resolve => setTimeout(resolve, 10));
      const domain2 = await DomainService.addDomain(project.id, 'second.com');
      await new Promise(resolve => setTimeout(resolve, 10));
      const domain3 = await DomainService.addDomain(project.id, 'third.com');

      const domains = await DomainService.getProjectDomains(project.id);

      expect(domains[0].id).toBe(domain3.id); // Newest first
      expect(domains[1].id).toBe(domain2.id);
      expect(domains[2].id).toBe(domain1.id);
    });

    it('should return empty array for project with no domains', async () => {
      const {project} = await factories.createUserWithProject();

      const domains = await DomainService.getProjectDomains(project.id);

      expect(domains).toEqual([]);
    });
  });

  describe('getDns', () => {
    const dnsError = (code: string) => Object.assign(new Error(code), {code});

    it('names the provider the nameservers belong to', async () => {
      vi.spyOn(Resolver.prototype, 'resolveNs').mockResolvedValue(['kim.ns.cloudflare.com', 'walt.ns.cloudflare.com']);

      const result = await DomainService.getDns({id: 'dns-known', domain: 'example.com'});

      expect(result).toEqual({provider: {name: 'Cloudflare', url: 'https://dash.cloudflare.com'}});
    });

    it('uses the parent zone for a subdomain without its own nameservers', async () => {
      const resolveNs = vi.spyOn(Resolver.prototype, 'resolveNs').mockImplementation(async host => {
        if (host === 'example.co.uk') return ['ns1.domaincontrol.com'];
        throw dnsError('ENODATA');
      });

      const result = await DomainService.getDns({id: 'dns-parent', domain: 'mail.eu.example.co.uk'});

      expect(result.provider?.name).toBe('GoDaddy');
      expect(resolveNs.mock.calls.map(([host]) => host)).toEqual([
        'mail.eu.example.co.uk',
        'eu.example.co.uk',
        'example.co.uk',
      ]);
    });

    it.each([
      ['the provider is unknown', async () => ['ns1.example.net']],
      ['the domain does not exist', async () => Promise.reject(dnsError('ENOTFOUND'))],
      ['DNS does not answer', async () => Promise.reject(dnsError('ETIMEOUT'))],
      ['the name only contains a provider name', async () => ['ns.cloudflare.com.example.net']],
    ])('returns no provider when %s', async (label, answer) => {
      vi.spyOn(Resolver.prototype, 'resolveNs').mockImplementation(answer);

      expect(await DomainService.getDns({id: `dns-${label}`, domain: 'example.com'})).toEqual({provider: null});
    });
  });

  describe('getVerifiedDomains', () => {
    it('should return only verified domains', async () => {
      const {project} = await factories.createUserWithProject();

      const domain1 = await DomainService.addDomain(project.id, 'verified1.com');
      await DomainService.addDomain(project.id, 'unverified.com');
      const domain3 = await DomainService.addDomain(project.id, 'verified2.com');

      // Mark two as verified
      await prisma.domain.update({
        where: {id: domain1.id},
        data: {verified: true},
      });
      await prisma.domain.update({
        where: {id: domain3.id},
        data: {verified: true},
      });

      const verifiedDomains = await DomainService.getVerifiedDomains(project.id);

      expect(verifiedDomains).toHaveLength(2);
      expect(verifiedDomains.map(d => d.domain).sort()).toEqual(['verified1.com', 'verified2.com']);
    });

    it('should return empty array when no domains are verified', async () => {
      const {project} = await factories.createUserWithProject();

      await DomainService.addDomain(project.id, 'unverified1.com');
      await DomainService.addDomain(project.id, 'unverified2.com');

      const verifiedDomains = await DomainService.getVerifiedDomains(project.id);

      expect(verifiedDomains).toEqual([]);
    });
  });

  describe('checkVerification', () => {
    it('should check verification status with AWS SES', async () => {
      const {project} = await factories.createUserWithProject();

      const domain = await DomainService.addDomain(project.id, 'check-verification.com');

      const result = await DomainService.checkVerification(domain.id);

      expect(result.domain).toBe('check-verification.com');
      expect(result.tokens).toEqual(['token1', 'token2', 'token3']);
      expect(result.status).toBe('Success');
      expect(result.verified).toBe(true);

      expect(SESService.getIdentities).toHaveBeenCalledWith(['check-verification.com']);
    });

    it('should update domain to verified when SES returns Success', async () => {
      const {project} = await factories.createUserWithProject();

      const domain = await DomainService.addDomain(project.id, 'newly-verified.com');
      expect(domain.verified).toBe(false);

      await DomainService.checkVerification(domain.id);

      const updated = await prisma.domain.findUnique({where: {id: domain.id}});
      expect(updated?.verified).toBe(true);
    });

    it('should update domain to unverified when SES returns Pending', async () => {
      const {project} = await factories.createUserWithProject();

      const domain = await DomainService.addDomain(project.id, 'pending-domain.com');

      // Manually mark as verified
      await prisma.domain.update({
        where: {id: domain.id},
        data: {verified: true},
      });

      vi.spyOn(SESService, 'getIdentities').mockResolvedValueOnce([{domain: 'pending-domain.com', status: 'Pending'}]);

      await DomainService.checkVerification(domain.id);

      const updated = await prisma.domain.findUnique({where: {id: domain.id}});
      expect(updated?.verified).toBe(false);
    });

    it('writes and notifies only when the status changes', async () => {
      const {project} = await factories.createUserWithProject();
      const domain = await DomainService.addDomain(project.id, 'steady.com');
      const email = vi.spyOn(MembershipService, 'emailMembers').mockResolvedValue(undefined);

      const write = vi.spyOn(appPrisma.domain, 'updateMany');

      await DomainService.checkVerification(domain.id);
      await DomainService.checkVerification(domain.id);

      expect(email).toHaveBeenCalledTimes(1);
      expect(write).toHaveBeenCalledTimes(1);
    });

    it('shows the new status on the next read, without waiting for the cache', async () => {
      const {project} = await factories.createUserWithProject();
      const domain = await DomainService.addDomain(project.id, 'cached.com');
      expect((await DomainService.getProjectDomains(project.id))[0]?.verified).toBe(false);

      await DomainService.checkVerification(domain.id);

      expect((await DomainService.getProjectDomains(project.id))[0]?.verified).toBe(true);
      expect((await DomainService.id(domain.id))?.verified).toBe(true);
    });

    it('should throw error for non-existent domain', async () => {
      await expect(DomainService.checkVerification('00000000-0000-0000-0000-000000000000')).rejects.toThrow(
        /domain was not found/i,
      );
    });
  });

  describe('removeDomain', () => {
    it('should remove domain when not in use', async () => {
      const {project} = await factories.createUserWithProject();

      const domain = await DomainService.addDomain(project.id, 'remove-me.com');

      await DomainService.removeDomain(domain.id);

      const deleted = await prisma.domain.findUnique({where: {id: domain.id}});
      expect(deleted).toBeNull();
    });

    it('frees a removed domain to be added again', async () => {
      const {user, project} = await factories.createUserWithProject();
      const first = await DomainService.addDomain(project.id, 'reusable-domain.com');

      await DomainService.removeDomain(first.id);
      expect((await DomainService.checkDomainOwnership('reusable-domain.com', user.id)).exists).toBe(false);

      const again = await DomainService.addDomain(project.id, 'reusable-domain.com');
      expect(again).toMatchObject({domain: 'reusable-domain.com', projectId: project.id});
    });

    it('should throw error when domain is used in templates', async () => {
      const {project} = await factories.createUserWithProject();

      const domain = await DomainService.addDomain(project.id, 'used-in-template.com');

      await factories.createTemplate({
        projectId: project.id,
        from: 'sender@used-in-template.com',
      });

      await expect(DomainService.removeDomain(domain.id)).rejects.toThrow(HttpException);

      await expect(DomainService.removeDomain(domain.id)).rejects.toThrow(/used in.*template/i);
    });

    it('should throw error when domain is used in active campaigns', async () => {
      const {project} = await factories.createUserWithProject();

      const domain = await DomainService.addDomain(project.id, 'used-in-campaign.com');

      await factories.createCampaign({
        projectId: project.id,
        from: 'campaign@used-in-campaign.com',
        status: 'DRAFT',
      });

      await expect(DomainService.removeDomain(domain.id)).rejects.toThrow(HttpException);

      await expect(DomainService.removeDomain(domain.id)).rejects.toThrow(/used in.*campaign/i);
    });

    it('should allow removal when campaign is SENT (completed)', async () => {
      const {project} = await factories.createUserWithProject();

      const domain = await DomainService.addDomain(project.id, 'completed-campaign.com');

      await factories.createCampaign({
        projectId: project.id,
        from: 'campaign@completed-campaign.com',
        status: 'SENT',
      });

      // Should not throw
      await DomainService.removeDomain(domain.id);

      const deleted = await prisma.domain.findUnique({where: {id: domain.id}});
      expect(deleted).toBeNull();
    });

    it('should throw error for non-existent domain', async () => {
      await expect(DomainService.removeDomain('00000000-0000-0000-0000-000000000000')).rejects.toThrow(
        /domain was not found/i,
      );
    });

    it('should check usage in multiple templates', async () => {
      const {project} = await factories.createUserWithProject();

      const domain = await DomainService.addDomain(project.id, 'multi-use.com');

      await factories.createTemplate({
        projectId: project.id,
        from: 'sender1@multi-use.com',
      });
      await factories.createTemplate({
        projectId: project.id,
        from: 'sender2@multi-use.com',
      });
      await factories.createTemplate({
        projectId: project.id,
        from: 'sender3@multi-use.com',
      });

      await expect(DomainService.removeDomain(domain.id)).rejects.toThrow(/3 template/i);
    });
  });

  describe('checkSubdomainOfDisabledRoot', () => {
    it.each([
      ['example.com', 'mail.example.com'],
      ['example.com.br', 'mail.example.com.br'],
      ['example.co.uk', 'mail.example.co.uk'],
    ])('blocks subdomains of %s when its project is disabled', async (root, subdomain) => {
      const project = await factories.createProject({disabled: true});
      await factories.createDomain({projectId: project.id, domain: root});

      const result = await DomainService.checkSubdomainOfDisabledRoot(subdomain);

      expect(result).toEqual({blocked: true, projectName: project.name, projectId: project.id});
    });
  });

  describe('Edge Cases', () => {
    it('should handle subdomain correctly', async () => {
      const {project} = await factories.createUserWithProject();

      const domain = await DomainService.addDomain(project.id, 'mail.example.com');
      await prisma.domain.update({
        where: {id: domain.id},
        data: {verified: true},
      });

      const result = await DomainService.verifyEmailDomain('sender@mail.example.com', project.id);

      expect(result.domain).toBe('mail.example.com');

      // Different subdomain should fail
      await expect(DomainService.verifyEmailDomain('sender@other.example.com', project.id)).rejects.toThrow(
        /not registered/i,
      );
    });

    it('should handle email with multiple @ signs', async () => {
      const {project} = await factories.createUserWithProject();

      await expect(DomainService.verifyEmailDomain('user@@example.com', project.id)).rejects.toThrow(
        /invalid email format/i,
      );
    });

    it('should handle empty email string', async () => {
      const {project} = await factories.createUserWithProject();

      await expect(DomainService.verifyEmailDomain('', project.id)).rejects.toThrow(/invalid email format/i);
    });
  });

  describe('Concurrency', () => {
    it('should handle concurrent domain additions to same project', async () => {
      const {project} = await factories.createUserWithProject();

      // Add multiple domains concurrently
      const results = await Promise.all([
        DomainService.addDomain(project.id, 'concurrent1.com'),
        DomainService.addDomain(project.id, 'concurrent2.com'),
        DomainService.addDomain(project.id, 'concurrent3.com'),
      ]);

      expect(results).toHaveLength(3);
      expect(results.map(d => d.domain).sort()).toEqual(['concurrent1.com', 'concurrent2.com', 'concurrent3.com']);
    });

  });

  // GHSA-5572-jgph-jm78: DNS and SES treat domains case-insensitively, so a mixed-case variant of
  // another project's domain must be treated as that same domain everywhere.
  describe('case-insensitive domains', () => {
    it('stores a domain lowercased and starts SES verification with the lowercase name', async () => {
      const {project} = await factories.createUserWithProject();

      const result = await DomainService.addDomain(project.id, '  Example.COM ');

      expect(result.domain).toBe('example.com');
      expect(SESService.verifyDomain).toHaveBeenCalledWith('example.com');
    });

    it('finds another project\'s domain when it is submitted in a different case', async () => {
      const {project: victim} = await factories.createUserWithProject();
      const {user: attacker} = await factories.createUserWithProject();
      await factories.createDomain({projectId: victim.id, domain: 'victim.com'});

      const result = await DomainService.checkDomainOwnership('Victim.com', attacker.id);

      expect(result).toMatchObject({exists: true, projectId: victim.id, isMember: false});
    });

    it('blocks a mixed-case subdomain of a disabled project\'s domain', async () => {
      const project = await factories.createProject({disabled: true});
      await factories.createDomain({projectId: project.id, domain: 'example.com'});

      const result = await DomainService.checkSubdomainOfDisabledRoot('Mail.Example.com');

      expect(result).toEqual({blocked: true, projectName: project.name, projectId: project.id});
    });

    it('matches a sender address whatever the case of its domain', async () => {
      const {project} = await factories.createUserWithProject();
      await factories.createDomain({projectId: project.id, domain: 'example.com', verified: true});

      const result = await DomainService.verifyEmailDomain('hello@Example.COM', project.id);

      expect(result.domain).toBe('example.com');
    });

    it('keeps the SES identity while another project still holds the domain', async () => {
      const {project: owner} = await factories.createUserWithProject();
      const {project: other} = await factories.createUserWithProject();
      await factories.createDomain({projectId: owner.id, domain: 'shared.com'});
      const second = await DomainService.addDomain(other.id, 'Shared.com');

      await DomainService.removeDomain(second.id);

      expect(SESService.deleteIdentity).not.toHaveBeenCalled();
    });

    it('rejects a mixed-case domain written to the database directly', async () => {
      const {project} = await factories.createUserWithProject();

      await expect(factories.createDomain({projectId: project.id, domain: 'Example.com'})).rejects.toThrow(
        /domains_domain_lowercase/,
      );
    });
  });

  describe('getAuthentication', () => {
    function dnsError(code: string) {
      return Object.assign(new Error(code), {code});
    }

    /** Answers TXT lookups from a fixed zone; any other name doesn't exist. */
    function zone(records: Record<string, string[][] | Error>) {
      vi.spyOn(Resolver.prototype, 'resolveTxt').mockImplementation(async (host: string) => {
        const answer = records[host];
        if (answer instanceof Error) throw answer;
        if (!answer) throw dnsError('ENOTFOUND');
        return answer;
      });
    }

    async function projectWith(...domains: string[]) {
      const {project} = await factories.createUserWithProject();
      const created = [];
      for (const domain of domains) {
        created.push(await prisma.domain.create({data: {projectId: project.id, domain, verified: true}}));
      }
      return {projectId: project.id, ids: created.map(d => d.id)};
    }

    it('maps SES statuses and reads the DMARC policy, joining split TXT strings', async () => {
      vi.spyOn(SESService, 'getDomainAuthentication').mockResolvedValue(
        new Map([
          ['good.com', {dkim: 'Success', mailFrom: 'Success'}],
          ['half.com', {dkim: 'Failed', mailFrom: null}],
        ]),
      );
      zone({
        '_dmarc.good.com': [['v=spf1 -all'], ['v=DMARC1; p=Quar', 'antine; rua=mailto:d@good.com']],
      });
      const {projectId, ids} = await projectWith('good.com', 'half.com');

      const result = await DomainService.getAuthentication(projectId);

      expect(result[ids[0]!]).toEqual({dkim: 'pass', mailFrom: 'pass', dmarc: {status: 'found', policy: 'quarantine'}});
      expect(result[ids[1]!]).toEqual({dkim: 'fail', mailFrom: 'off', dmarc: {status: 'missing'}});
    });

    it("falls back to the root domain's record, preferring its subdomain policy", async () => {
      vi.spyOn(SESService, 'getDomainAuthentication').mockResolvedValue(new Map());
      zone({'_dmarc.acme.co.uk': [['v=DMARC1; p=reject; sp=none']]});
      const {projectId, ids} = await projectWith('mail.acme.co.uk');

      const result = await DomainService.getAuthentication(projectId);

      expect(result[ids[0]!]?.dmarc).toEqual({status: 'found', policy: 'none', inheritedFrom: 'acme.co.uk'});
      expect(result[ids[0]!]?.dkim).toBe('off');
    });

    it('reports an unanswered lookup as unknown rather than missing', async () => {
      vi.spyOn(SESService, 'getDomainAuthentication').mockResolvedValue(new Map());
      zone({'_dmarc.slow.com': dnsError('ETIMEOUT')});
      const {projectId, ids} = await projectWith('slow.com');

      const result = await DomainService.getAuthentication(projectId);

      expect(result[ids[0]!]?.dmarc).toEqual({status: 'unknown'});
    });
  });
});
