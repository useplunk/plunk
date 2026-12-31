import {afterEach, describe, expect, it, vi} from 'vitest';

const BASE_ENV: Record<string, string> = {
  JWT_SECRET: 'test-jwt-secret',
  API_URI: 'https://api.example.com',
  DASHBOARD_URI: 'https://app.example.com',
  LANDING_URI: 'https://example.com',
  WIKI_URI: 'https://wiki.example.com',
  AWS_SES_REGION: 'us-east-1',
  AWS_SES_ACCESS_KEY_ID: 'test-access-key',
  AWS_SES_SECRET_ACCESS_KEY: 'test-secret-key',
  REDIS_URL: 'redis://localhost:6379',
  DATABASE_URL: 'postgresql://localhost:5432/plunk',
  DIRECT_DATABASE_URL: 'postgresql://localhost:5432/plunk',
};

async function loadConstants(overrides: Record<string, string> = {}) {
  vi.resetModules();
  for (const [key, value] of Object.entries({...BASE_ENV, ...overrides})) {
    vi.stubEnv(key, value);
  }
  return import('../constants.js');
}

describe('URI constants trailing-slash normalization', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('strips a single trailing slash from API_URI, DASHBOARD_URI, LANDING_URI, and WIKI_URI', async () => {
    const constants = await loadConstants({
      API_URI: 'https://api.example.com/',
      DASHBOARD_URI: 'https://app.example.com/',
      LANDING_URI: 'https://example.com/',
      WIKI_URI: 'https://wiki.example.com/',
    });

    expect(constants.API_URI).toBe('https://api.example.com');
    expect(constants.DASHBOARD_URI).toBe('https://app.example.com');
    expect(constants.LANDING_URI).toBe('https://example.com');
    expect(constants.WIKI_URI).toBe('https://wiki.example.com');
  });

  it('strips multiple trailing slashes while preserving subpaths', async () => {
    const constants = await loadConstants({
      API_URI: 'https://example.com/api///',
      DASHBOARD_URI: 'https://example.com/app//',
      LANDING_URI: 'https://example.com///',
      WIKI_URI: 'https://example.com/docs//',
    });

    expect(constants.API_URI).toBe('https://example.com/api');
    expect(constants.DASHBOARD_URI).toBe('https://example.com/app');
    expect(constants.LANDING_URI).toBe('https://example.com');
    expect(constants.WIKI_URI).toBe('https://example.com/docs');
  });

  it('leaves URIs without trailing slashes and empty WIKI_URI unchanged', async () => {
    const constants = await loadConstants({
      API_URI: 'https://api.example.com',
      DASHBOARD_URI: 'https://app.example.com',
      LANDING_URI: 'https://example.com',
      WIKI_URI: '',
    });

    expect(constants.API_URI).toBe('https://api.example.com');
    expect(constants.DASHBOARD_URI).toBe('https://app.example.com');
    expect(constants.LANDING_URI).toBe('https://example.com');
    expect(constants.WIKI_URI).toBe('');
  });
});

describe('SMTP_ENABLED', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('is on when a domain is set or SMTP_ENABLED is true', async () => {
    expect((await loadConstants({SMTP_DOMAIN: 'smtp.example.com'})).SMTP_ENABLED).toBe(true);
    expect((await loadConstants({SMTP_DOMAIN: '', SMTP_ENABLED: 'true'})).SMTP_ENABLED).toBe(true);
  });

  it('is off with DISABLE_SMTP, whatever the other settings say', async () => {
    const constants = await loadConstants({
      SMTP_DOMAIN: 'smtp.example.com',
      SMTP_ENABLED: 'true',
      DISABLE_SMTP: 'true',
    });

    expect(constants.SMTP_ENABLED).toBe(false);
  });
});
