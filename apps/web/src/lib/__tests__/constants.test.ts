import {afterEach, describe, expect, it, vi} from 'vitest';

async function loadConstants(overrides: Record<string, string> = {}) {
  vi.resetModules();
  for (const [key, value] of Object.entries(overrides)) {
    vi.stubEnv(key, value);
  }
  return import('../constants');
}

describe('web URI constants trailing-slash normalization', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('strips trailing slashes from NEXT_PUBLIC_* URI constants', async () => {
    const constants = await loadConstants({
      NEXT_PUBLIC_API_URI: 'https://api.example.com/',
      NEXT_PUBLIC_DASHBOARD_URI: 'https://app.example.com//',
      NEXT_PUBLIC_LANDING_URI: 'https://example.com/',
      NEXT_PUBLIC_WIKI_URI: 'https://wiki.example.com///',
    });

    expect(constants.API_URI).toBe('https://api.example.com');
    expect(constants.DASHBOARD_URI).toBe('https://app.example.com');
    expect(constants.LANDING_URI).toBe('https://example.com');
    expect(constants.WIKI_URI).toBe('https://wiki.example.com');
  });

  it('preserves subpaths and falls back to defaults when unset', async () => {
    const constants = await loadConstants({
      NEXT_PUBLIC_API_URI: 'https://example.com/api/',
      NEXT_PUBLIC_DASHBOARD_URI: '',
      NEXT_PUBLIC_LANDING_URI: '',
      NEXT_PUBLIC_WIKI_URI: '',
    });

    expect(constants.API_URI).toBe('https://example.com/api');
    expect(constants.DASHBOARD_URI).toBe('http://localhost:3000');
    expect(constants.LANDING_URI).toBe('http://localhost:4000');
    expect(constants.WIKI_URI).toBe('http://localhost:1000');
  });
});
