import type {Request, Response} from 'express';

import {GITHUB_OAUTH_CLIENT, GITHUB_OAUTH_ENABLED, GITHUB_OAUTH_SECRET} from '../../app/constants.js';

import {finishOAuth, providerJson, startOAuth, type OAuthProvider} from './flow.js';
import {CatchAsync} from '../../utils/asyncHandler.js';
import {Controller, Get} from '../../utils/routing.js';

const github: OAuthProvider = {
  name: 'GitHub',
  type: 'GITHUB_OAUTH',
  path: 'github',
  enabled: GITHUB_OAUTH_ENABLED,
  clientId: GITHUB_OAUTH_CLIENT,
  clientSecret: GITHUB_OAUTH_SECRET,
  authorizeUrl: 'https://github.com/login/oauth/authorize',
  authorizeParams: {scope: 'user:email'},
  tokenUrl: 'https://github.com/login/oauth/access_token',
  async fetchEmail(accessToken) {
    const emails = await providerJson<{email?: unknown; primary?: boolean; verified?: boolean}[]>(
      'https://api.github.com/user/emails',
      accessToken,
    );
    const primary = Array.isArray(emails) ? emails.find(e => e.primary) : undefined;
    return primary ? {email: primary.email, verified: primary.verified === true} : null;
  },
};

@Controller('github')
export class Github {
  @Get('outbound')
  @CatchAsync
  public sendToOutbound(req: Request, res: Response) {
    return startOAuth(github, res);
  }

  @Get('callback')
  @CatchAsync
  public async callback(req: Request, res: Response) {
    return finishOAuth(github, req, res);
  }
}
