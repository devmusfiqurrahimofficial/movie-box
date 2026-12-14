import { ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Env } from '../config/env';

const digest = (s: string) => createHash('sha256').update(s).digest();

/**
 * Per-IP throttling, except for the Next.js server's own server-side fetches: they all
 * arrive from one IP and would otherwise share a single bucket for every visitor.
 * They prove themselves with INTERNAL_API_TOKEN (never sent to browsers).
 */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  @Inject(ConfigService) private readonly config!: ConfigService<Env, true>;

  protected override async shouldSkip(ctx: ExecutionContext): Promise<boolean> {
    const token = ctx
      .switchToHttp()
      .getRequest<Request>()
      .get('x-internal-token');
    if (
      token &&
      timingSafeEqual(
        digest(token),
        digest(this.config.get('INTERNAL_API_TOKEN', { infer: true })),
      )
    )
      return true;
    return super.shouldSkip(ctx);
  }
}
