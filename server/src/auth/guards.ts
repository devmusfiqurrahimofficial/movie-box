import {
  applyDecorators,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthService, AuthUser } from './auth.service';
import { ACCESS_COOKIE, readCookie } from './cookies';

export type AuthedRequest = Request & { user?: AuthUser };

/** Valid access-token cookie → req.user. */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    req.user = await this.auth.verifyAccess(readCookie(req, ACCESS_COOKIE));
    return true;
  }
}

/** Runs after JwtAuthGuard; separate so a future non-admin role can't slip through. */
@Injectable()
export class AdminRoleGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    if (req.user?.role !== 'admin') throw new ForbiddenException();
    return true;
  }
}

export const AdminOnly = () =>
  applyDecorators(UseGuards(JwtAuthGuard, AdminRoleGuard));
