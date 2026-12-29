import type {Request, Response} from 'express';

import {
  AUTHENTIK_OAUTH_CLIENT,
  AUTHENTIK_OAUTH_ENABLED,
  AUTHENTIK_OAUTH_SECRET,
  AUTHENTIK_OAUTH_URL,
} from '../../app/constants.js';

import {finishOAuth, providerJson, startOAuth, type OAuthProvider} from './flow.js';
import {CatchAsync} from '../../utils/asyncHandler.js';
import {Controller, Get} from '../../utils/routing.js';

// Authentik serves every OAuth application from the same paths under its own address
const AUTHENTIK_OAUTH_BASE = `${AUTHENTIK_OAUTH_URL.replace(/\/+$/, '')}/application/o`;

const authentik: OAuthProvider = {
  name: 'Authentik',
  type: 'AUTHENTIK_OAUTH',
  path: 'authentik',
  enabled: AUTHENTIK_OAUTH_ENABLED,
  clientId: AUTHENTIK_OAUTH_CLIENT,
  clientSecret: AUTHENTIK_OAUTH_SECRET,
  authorizeUrl: `${AUTHENTIK_OAUTH_BASE}/authorize/`,
  authorizeParams: {scope: 'openid email'},
  tokenUrl: `${AUTHENTIK_OAUTH_BASE}/token/`,
  async fetchEmail(accessToken) {
    const info = await providerJson<{email?: unknown}>(`${AUTHENTIK_OAUTH_BASE}/userinfo/`, accessToken);
    // Authentik is the instance's own directory, run by whoever runs this Plunk, so its addresses
    // are trusted as they are. Its `email_verified` claim depends on the scope mapping (recent
    // versions send false by default), so requiring it would lock out every Authentik user.
    return info ? {email: info.email, verified: true} : null;
  },
};

@Controller('authentik')
export class Authentik {
  @Get('outbound')
  @CatchAsync
  public sendToOutbound(req: Request, res: Response) {
    return startOAuth(authentik, res);
  }

  @Get('callback')
  @CatchAsync
  public async callback(req: Request, res: Response) {
    return finishOAuth(authentik, req, res);
  }
}
