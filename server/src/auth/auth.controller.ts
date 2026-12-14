import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AuthService, AuthUser } from './auth.service';
import {
  clearAuthCookies,
  DEVICE_COOKIE,
  readCookie,
  REFRESH_COOKIE,
  setAuthCookies,
  setDeviceCookie,
} from './cookies';
import { AdminOnly, type AuthedRequest } from './guards';
import { LoginDto } from './login.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async login(
    @Body() { email, password }: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthUser> {
    const result = await this.auth.login(
      email,
      password,
      readCookie(req, DEVICE_COOKIE),
    );
    setAuthCookies(res, result);
    setDeviceCookie(res, result.device);
    return this.auth.admin;
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthUser> {
    try {
      setAuthCookies(
        res,
        await this.auth.refresh(readCookie(req, REFRESH_COOKIE)),
      );
      return this.auth.admin;
    } catch (err) {
      clearAuthCookies(res); // dead session: don't leave stale cookies behind
      throw err;
    }
  }

  @Post('logout')
  @HttpCode(204)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.logout(readCookie(req, REFRESH_COOKIE));
    clearAuthCookies(res);
  }

  @Get('me')
  @AdminOnly()
  me(@Req() req: AuthedRequest): AuthUser | undefined {
    return req.user;
  }
}
