import type { CookieOptions, Request, Response } from 'express';
import {
  ACCESS_TTL_S,
  DEVICE_TTL_S,
  REFRESH_TTL_S,
  type TokenPair,
} from './auth.service';

export const ACCESS_COOKIE = 'mb_access';
export const REFRESH_COOKIE = 'mb_refresh';
export const DEVICE_COOKIE = 'mb_device';

// Path '/': the browser reaches the API through the Next.js /api proxy, so the
// API can't know the public path prefix. httpOnly + Strict keep them off-limits to JS and other sites.
const base: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'strict',
  path: '/',
};

export function setAuthCookies(
  res: Response,
  { access, refresh }: TokenPair,
): void {
  res.cookie(ACCESS_COOKIE, access, { ...base, maxAge: ACCESS_TTL_S * 1000 });
  res.cookie(REFRESH_COOKIE, refresh, {
    ...base,
    maxAge: REFRESH_TTL_S * 1000,
  });
}

/** Kept across logouts on purpose: it only says "this browser logged in before". */
export function setDeviceCookie(res: Response, device: string): void {
  res.cookie(DEVICE_COOKIE, device, { ...base, maxAge: DEVICE_TTL_S * 1000 });
}

export function clearAuthCookies(res: Response): void {
  res.clearCookie(ACCESS_COOKIE, base);
  res.clearCookie(REFRESH_COOKIE, base);
}

export function readCookie(req: Request, name: string): string | undefined {
  const value = (req.cookies as Record<string, unknown> | undefined)?.[name];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}
