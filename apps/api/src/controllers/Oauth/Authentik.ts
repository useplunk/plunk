import {Controller, Get} from '@overnightjs/core';
import type {NextFunction, Request, Response} from 'express';

import {
  API_URI,
  AUTHENTIK_OAUTH_CLIENT,
  AUTHENTIK_OAUTH_ENABLED,
  AUTHENTIK_OAUTH_SECRET,
  AUTHENTIK_OAUTH_URL,
  DASHBOARD_URI,
  DISABLE_SIGNUPS,
} from '../../app/constants.js';
import {prisma} from '../../database/prisma.js';
import {BadRequest} from '../../exceptions/index.js';
import {jwt} from '../../middleware/auth.js';
import {NtfyService} from '../../services/NtfyService.js';
import {UserService} from '../../services/UserService.js';
import {CatchAsync} from '../../utils/asyncHandler.js';

import {issueOAuthState, verifyOAuthState} from './state.js';

// Authentik serves every OAuth application from the same paths under its own address
const AUTHENTIK_OAUTH_BASE = `${AUTHENTIK_OAUTH_URL.replace(/\/+$/, '')}/application/o`;

@Controller('authentik')
export class Authentik {
  @Get('outbound')
  public sendToOutbound(req: Request, res: Response) {
    if (!AUTHENTIK_OAUTH_ENABLED) {
      return res.status(404).json({error: 'Authentik OAuth is not configured'});
    }

    return res.redirect(
      `${AUTHENTIK_OAUTH_BASE}/authorize/?scope=openid%20email&response_type=code&redirect_uri=${API_URI}/oauth/authentik/callback&client_id=${AUTHENTIK_OAUTH_CLIENT}&state=${issueOAuthState(res)}`,
    );
  }

  @Get('callback')
  @CatchAsync
  public async callback(req: Request, res: Response, _next: NextFunction) {
    if (!AUTHENTIK_OAUTH_ENABLED) {
      return res.status(404).json({error: 'Authentik OAuth is not configured'});
    }
    const {code} = req.query;

    if (!verifyOAuthState(req, res)) {
      return res.redirect(DASHBOARD_URI + '/auth/login?message=Invalid OAuth state, please try again');
    }

    if (!code || typeof code !== 'string') {
      return res.redirect(DASHBOARD_URI + '/auth/login?message=Invalid OAuth callback');
    }

    const data = new URLSearchParams({
      client_id: AUTHENTIK_OAUTH_CLIENT,
      client_secret: AUTHENTIK_OAUTH_SECRET,
      code: code as string,
      redirect_uri: `${API_URI}/oauth/authentik/callback`,
      grant_type: 'authorization_code',
    });

    const tokenResponse = await fetch(`${AUTHENTIK_OAUTH_BASE}/token/`, {
      method: 'POST',
      headers: {'Content-type': 'application/x-www-form-urlencoded'},
      body: data,
    }).then(res => res.json());

    if (!tokenResponse.access_token) {
      return res.redirect(DASHBOARD_URI + '/auth/login?message=Failed to authenticate with Authentik');
    }

    const userInfoResponse = await fetch(`${AUTHENTIK_OAUTH_BASE}/userinfo/`, {
      headers: {Authorization: `Bearer ${tokenResponse.access_token}`},
    }).then(res => res.json());

    if (!userInfoResponse.email || typeof userInfoResponse.email !== 'string') {
      return res.redirect(DASHBOARD_URI + '/auth/login?message=Failed to retrieve email from Authentik');
    }

    const email = userInfoResponse.email;

    let user = await UserService.email(email);
    let isNewUser = false;

    if (!user) {
      if (DISABLE_SIGNUPS) {
        throw new BadRequest('New user signups are currently disabled');
      }

      user = await prisma.user.create({
        data: {
          email,
          type: 'AUTHENTIK_OAUTH',
          emailVerified: true,
          ...UserService.termsAcceptance(),
        },
      });
      isNewUser = true;
    }

    if (user.type !== 'AUTHENTIK_OAUTH') {
      return res.redirect(DASHBOARD_URI + '/auth/login?message=You used another form of authentication');
    }

    if (isNewUser) {
      await NtfyService.notifyUserOAuthSignup(user.email, user.id, 'Authentik');
    }

    const token = jwt.sign(user.id);
    const cookie = UserService.cookieOptions();

    res.cookie(UserService.COOKIE_NAME, token, cookie).redirect(DASHBOARD_URI);
  }
}
