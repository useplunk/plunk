import type {Request, Response} from 'express';

import {GOOGLE_OAUTH_CLIENT, GOOGLE_OAUTH_ENABLED, GOOGLE_OAUTH_SECRET} from '../../app/constants.js';

import {finishOAuth, providerJson, startOAuth, type OAuthProvider} from './flow.js';
import {CatchAsync} from '../../utils/asyncHandler.js';
import {Controller, Get} from '../../utils/routing.js';

const google: OAuthProvider = {
  name: 'Google',
  type: 'GOOGLE_OAUTH',
  path: 'google',
  enabled: GOOGLE_OAUTH_ENABLED,
  clientId: GOOGLE_OAUTH_CLIENT,
  clientSecret: GOOGLE_OAUTH_SECRET,
  authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
  authorizeParams: {
    scope: 'https://www.googleapis.com/auth/userinfo.email',
    access_type: 'offline',
    include_granted_scopes: 'true',
    prompt: 'select_account',
  },
  tokenUrl: 'https://oauth2.googleapis.com/token',
  async fetchEmail(accessToken) {
    const info = await providerJson<{email?: unknown; email_verified?: boolean}>(
      'https://www.googleapis.com/oauth2/v3/userinfo',
      accessToken,
    );
    return info ? {email: info.email, verified: info.email_verified === true} : null;
  },
};

@Controller('google')
export class Google {
  @Get('outbound')
  @CatchAsync
  public sendToOutbound(req: Request, res: Response) {
    return startOAuth(google, res);
  }

  @Get('callback')
  @CatchAsync
  public async callback(req: Request, res: Response) {
    return finishOAuth(google, req, res);
  }
}
