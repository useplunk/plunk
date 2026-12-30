/** GET /config: what this instance is and which optional features it has switched on. */
export interface ConfigResponse {
  environment: string;
  urls: {
    api: string;
    dashboard: string;
    landing: string;
    wiki: string | null;
  };
  features: {
    billing: {enabled: boolean};
    storage: {s3Enabled: boolean};
    authProviders: {authentik: boolean; github: boolean; google: boolean};
    signup: {signupsDisabled: boolean};
    captcha: {turnstileSiteKey: string | null};
    twoFactor: {enabled: boolean};
    email: {trackingToggleEnabled: boolean};
    /** The address AI apps connect to; null when the hosted MCP server is off. */
    mcp: {url: string | null};
    sponsor: {enabled: boolean};
    smtp: {
      enabled: boolean;
      domain: string | null;
      ports: {secure: number; submission: number} | null;
    };
  };
  aws: {
    sesRegion: string;
    mailFromSubdomain: string;
  };
}
