import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import bcrypt from 'bcryptjs';
import { Model } from 'mongoose';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Env } from '../config/env';
import { RefreshToken } from '../database/schemas/refresh-token.schema';

export const ACCESS_TTL_S = 15 * 60;
export const REFRESH_TTL_S = 7 * 24 * 60 * 60;
export const DEVICE_TTL_S = 180 * 24 * 60 * 60;
/** Failed logins allowed per minute across ALL clients: caps brute force and bcrypt CPU even if IPs are spoofed. */
export const GLOBAL_FAILED_LOGINS_PER_MIN = 30;

export interface AuthUser {
  email: string;
  role: 'admin';
}
export interface TokenPair {
  access: string;
  refresh: string;
}
/** `device` marks a browser that logged in before (OWASP "device cookie"): it may log in while the global cap is full. */
export type LoginResult = TokenPair & { device: string };

const sha256 = (s: string) => createHash('sha256').update(s).digest();
/** Hash both sides first so lengths match and the compare time leaks nothing. */
const safeEqual = (a: string, b: string) =>
  timingSafeEqual(sha256(a), sha256(b));

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly adminEmail: string;
  private readonly adminHash: string;
  private readonly accessSecret: string;
  private readonly refreshSecret: string;
  private failedLogins: number[] = [];

  constructor(
    private readonly jwt: JwtService,
    @InjectModel(RefreshToken.name)
    private readonly tokens: Model<RefreshToken>,
    config: ConfigService<Env, true>,
  ) {
    this.adminEmail = config.get('ADMIN_EMAIL', { infer: true });
    this.adminHash = config.get('ADMIN_PASSWORD_HASH', { infer: true });
    this.accessSecret = config.get('JWT_ACCESS_SECRET', { infer: true });
    this.refreshSecret = config.get('JWT_REFRESH_SECRET', { infer: true });
  }

  get admin(): AuthUser {
    return { email: this.adminEmail, role: 'admin' };
  }

  async login(
    email: string,
    password: string,
    device?: string,
  ): Promise<LoginResult> {
    const now = Date.now();
    this.failedLogins = this.failedLogins.filter((t) => now - t < 60_000);
    // Strangers' failures can fill the cap; a known device still gets in (per-IP throttle still applies).
    if (
      this.failedLogins.length >= GLOBAL_FAILED_LOGINS_PER_MIN &&
      !(await this.isKnownDevice(device))
    ) {
      throw new HttpException(
        'Too many login attempts',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const emailOk = safeEqual(email.trim().toLowerCase(), this.adminEmail);
    // Always pay the bcrypt cost, so a wrong email takes as long as a wrong password.
    const passwordOk = await bcrypt.compare(password, this.adminHash);
    if (!emailOk || !passwordOk) {
      this.failedLogins.push(now);
      throw new UnauthorizedException('Invalid email or password');
    }
    const [tokens, deviceToken] = await Promise.all([
      this.issue(),
      this.jwt.signAsync(
        { sub: 'admin', typ: 'device' }, // no role claim: verifyAccess rejects it
        {
          secret: this.accessSecret,
          expiresIn: DEVICE_TTL_S,
          algorithm: 'HS256',
        },
      ),
    ]);
    return { ...tokens, device: deviceToken };
  }

  private async isKnownDevice(token: string | undefined): Promise<boolean> {
    if (!token) return false;
    try {
      const p = await this.jwt.verifyAsync<{ sub?: unknown; typ?: unknown }>(
        token,
        { secret: this.accessSecret, algorithms: ['HS256'] },
      );
      return p.sub === 'admin' && p.typ === 'device';
    } catch {
      return false;
    }
  }

  /** Rotation: the presented refresh token is consumed; a second use means it was replayed. */
  async refresh(token: string | undefined): Promise<TokenPair> {
    const jti = await this.verifyRefresh(token);
    const consumed = await this.tokens.findOneAndDelete({
      jtiHash: sha256(jti).toString('hex'),
    });
    if (!consumed) {
      // Validly signed but already used (or logged out): assume theft and end every session.
      await this.tokens.deleteMany({});
      this.logger.warn('Refresh token reuse detected; all sessions revoked');
      throw new UnauthorizedException();
    }
    return this.issue();
  }

  async logout(token: string | undefined): Promise<void> {
    try {
      const jti = await this.verifyRefresh(token);
      await this.tokens.deleteOne({ jtiHash: sha256(jti).toString('hex') });
    } catch {
      // already invalid: nothing to revoke
    }
  }

  async verifyAccess(token: string | undefined): Promise<AuthUser> {
    if (!token) throw new UnauthorizedException();
    try {
      const payload = await this.jwt.verifyAsync<{
        sub?: unknown;
        role?: unknown;
      }>(token, { secret: this.accessSecret, algorithms: ['HS256'] });
      if (payload.sub !== 'admin' || payload.role !== 'admin')
        throw new Error('claims');
    } catch {
      throw new UnauthorizedException();
    }
    return this.admin;
  }

  private async verifyRefresh(token: string | undefined): Promise<string> {
    if (!token) throw new UnauthorizedException();
    try {
      const payload = await this.jwt.verifyAsync<{
        sub?: unknown;
        jti?: unknown;
      }>(token, { secret: this.refreshSecret, algorithms: ['HS256'] });
      if (payload.sub !== 'admin' || typeof payload.jti !== 'string')
        throw new Error('claims');
      return payload.jti;
    } catch {
      throw new UnauthorizedException();
    }
  }

  private async issue(): Promise<TokenPair> {
    const jti = randomUUID();
    await this.tokens.create({
      jtiHash: sha256(jti).toString('hex'),
      expiresAt: new Date(Date.now() + REFRESH_TTL_S * 1000),
    });
    const [access, refresh] = await Promise.all([
      this.jwt.signAsync(
        { sub: 'admin', role: 'admin' },
        {
          secret: this.accessSecret,
          expiresIn: ACCESS_TTL_S,
          algorithm: 'HS256',
        },
      ),
      this.jwt.signAsync(
        { sub: 'admin' },
        {
          secret: this.refreshSecret,
          expiresIn: REFRESH_TTL_S,
          jwtid: jti,
          algorithm: 'HS256',
        },
      ),
    ]);
    return { access, refresh };
  }
}
