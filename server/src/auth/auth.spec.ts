import { JwtService } from '@nestjs/jwt';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import request, { type Response } from 'supertest';
import { TEST_ADMIN } from '../../test/auth-fixtures';
import { createTestApp, type TestApp } from '../../test/create-test-app';
import { RefreshToken } from '../database/schemas/refresh-token.schema';
import { GLOBAL_FAILED_LOGINS_PER_MIN } from './auth.service';
import { ACCESS_COOKIE, DEVICE_COOKIE, REFRESH_COOKIE } from './cookies';

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET!;
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET!;
const jwt = new JwtService();

/** name → { value, attrs } from Set-Cookie headers. */
function cookies(
  res: Response,
): Record<string, { value: string; attrs: string }> {
  const raw =
    (res.headers['set-cookie'] as unknown as string[] | undefined) ?? [];
  return Object.fromEntries(
    raw.map((c) => {
      const [pair, ...attrs] = c.split('; ');
      const i = pair.indexOf('=');
      return [
        pair.slice(0, i),
        { value: pair.slice(i + 1), attrs: attrs.join('; ') },
      ];
    }),
  );
}
const asCookie = (name: string, value: string) => `${name}=${value}`;

describe('Auth', () => {
  let app: TestApp;
  let tokens: Model<RefreshToken>;

  // Fresh app per test: the login throttle (5/min) is per app instance.
  beforeEach(async () => {
    app = await createTestApp();
    tokens = app.get(getModelToken(RefreshToken.name));
    await tokens.deleteMany({});
  });
  afterEach(() => app.close());

  const http = () => request(app.getHttpServer());
  const login = () =>
    http()
      .post('/auth/login')
      .send({ email: TEST_ADMIN.email, password: TEST_ADMIN.password });

  describe('login', () => {
    it('sets httpOnly Secure SameSite=Strict cookies with 15m / 7d lifetimes', async () => {
      const res = await login().expect(200);
      expect(res.body).toEqual({ email: TEST_ADMIN.email, role: 'admin' });
      const c = cookies(res);
      for (const name of [ACCESS_COOKIE, REFRESH_COOKIE]) {
        expect(c[name].attrs).toMatch(/HttpOnly/);
        expect(c[name].attrs).toMatch(/Secure/);
        expect(c[name].attrs).toMatch(/SameSite=Strict/);
        expect(c[name].attrs).toMatch(/Path=\//);
      }
      expect(c[ACCESS_COOKIE].attrs).toMatch(/Max-Age=900/);
      expect(c[REFRESH_COOKIE].attrs).toMatch(/Max-Age=604800/);
      expect(await tokens.countDocuments()).toBe(1);
    });

    it('email is case-insensitive', async () => {
      await http()
        .post('/auth/login')
        .send({
          email: TEST_ADMIN.email.toUpperCase(),
          password: TEST_ADMIN.password,
        })
        .expect(200);
    });

    it('wrong password and wrong email give the same generic 401, no cookies', async () => {
      const a = await http()
        .post('/auth/login')
        .send({ email: TEST_ADMIN.email, password: 'wrong-password' })
        .expect(401);
      const b = await http()
        .post('/auth/login')
        .send({ email: 'other@test.local', password: TEST_ADMIN.password })
        .expect(401);
      expect(a.body).toEqual(b.body);
      expect(a.body).toEqual({
        statusCode: 401,
        message: 'Invalid email or password',
        error: 'Unauthorized',
      });
      expect(a.headers['set-cookie']).toBeUndefined();
      expect(await tokens.countDocuments()).toBe(0);
    });

    it.each([
      [{}],
      [{ email: 'not-an-email', password: 'x' }],
      [{ email: TEST_ADMIN.email, password: '' }],
      [{ email: { $ne: null }, password: { $ne: null } }],
      [
        {
          email: TEST_ADMIN.email,
          password: TEST_ADMIN.password,
          role: 'admin',
        },
      ],
    ])('rejects body %j with 400', async (body) => {
      await http().post('/auth/login').send(body).expect(400);
    });

    it('throttles the 6th attempt in a minute with 429', async () => {
      for (let i = 0; i < 5; i++)
        await http()
          .post('/auth/login')
          .send({ email: TEST_ADMIN.email, password: 'nope' })
          .expect(401);
      await login().expect(429);
    });
  });

  describe('throttling behind the Next.js proxy', () => {
    const bad = (headers: Record<string, string> = {}) =>
      http()
        .post('/auth/login')
        .set(headers)
        .send({ email: TEST_ADMIN.email, password: 'nope' });
    const INTERNAL = { 'x-internal-token': process.env.INTERNAL_API_TOKEN! };

    it('INTERNAL_API_TOKEN skips the per-IP limit; a wrong token does not', async () => {
      for (let i = 0; i < 7; i++) await bad(INTERNAL).expect(401);
      for (let i = 0; i < 5; i++)
        await bad({ 'x-internal-token': 'wrong' }).expect(401);
      await bad({ 'x-internal-token': 'wrong' }).expect(429);
    });

    it('caps failed logins globally (30/min) even when the per-IP limit is bypassed', async () => {
      const device = cookies(await login().expect(200))[DEVICE_COOKIE].value;
      for (let i = 0; i < GLOBAL_FAILED_LOGINS_PER_MIN; i++)
        await bad(INTERNAL).expect(401);
      const res = await bad(INTERNAL).expect(429);
      expect(res.body).toMatchObject({ message: 'Too many login attempts' });
      await login().set(INTERNAL).expect(429); // checked before bcrypt, so even the right password waits
      // ...unless this browser logged in before: attackers can't lock the admin out
      await login()
        .set(INTERNAL)
        .set('Cookie', asCookie(DEVICE_COOKIE, device))
        .expect(200);
      // a device cookie is not an access token, and a forged one doesn't help
      await http()
        .get('/auth/me')
        .set('Cookie', asCookie(ACCESS_COOKIE, device))
        .expect(401);
      const forged = await jwt.signAsync(
        { sub: 'admin', typ: 'device' },
        { secret: 'x'.repeat(32) },
      );
      await login()
        .set(INTERNAL)
        .set('Cookie', asCookie(DEVICE_COOKIE, forged))
        .expect(429);
    }, 30_000);
  });

  describe('me / guards', () => {
    it('valid access cookie → 200', async () => {
      const access = cookies(await login())[ACCESS_COOKIE].value;
      const res = await http()
        .get('/auth/me')
        .set('Cookie', asCookie(ACCESS_COOKIE, access))
        .expect(200);
      expect(res.body).toEqual({ email: TEST_ADMIN.email, role: 'admin' });
    });

    it.each([
      ['no cookie', () => undefined],
      ['garbage', () => 'abc.def.ghi'],
      [
        'expired',
        () =>
          jwt.sign(
            { sub: 'admin', role: 'admin' },
            { secret: ACCESS_SECRET, expiresIn: -10 },
          ),
      ],
      [
        'signed with refresh secret',
        () =>
          jwt.sign({ sub: 'admin', role: 'admin' }, { secret: REFRESH_SECRET }),
      ],
      [
        'wrong role',
        () =>
          jwt.sign({ sub: 'admin', role: 'user' }, { secret: ACCESS_SECRET }),
      ],
      [
        'alg none',
        () =>
          `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(
            '{"sub":"admin","role":"admin"}',
          ).toString('base64url')}.`,
      ],
    ])('%s → 401', async (_name, make) => {
      const token = make();
      const req = http().get('/auth/me');
      if (token) req.set('Cookie', asCookie(ACCESS_COOKIE, token));
      const res = await req.expect(401);
      expect(res.body).toEqual({ statusCode: 401, message: 'Unauthorized' });
    });

    it('tampered signature → 401', async () => {
      const access = cookies(await login())[ACCESS_COOKIE].value;
      const [h, p, s] = access.split('.');
      const tampered = `${h}.${p}.${s.slice(0, -2)}${s.endsWith('AA') ? 'BB' : 'AA'}`;
      await http()
        .get('/auth/me')
        .set('Cookie', asCookie(ACCESS_COOKIE, tampered))
        .expect(401);
      // payload swap keeps the old signature
      const forged = `${h}.${Buffer.from('{"sub":"admin","role":"admin","exp":9999999999}').toString('base64url')}.${s}`;
      await http()
        .get('/auth/me')
        .set('Cookie', asCookie(ACCESS_COOKIE, forged))
        .expect(401);
    });
  });

  describe('refresh rotation', () => {
    it('issues a new pair and consumes the old refresh token', async () => {
      const first = cookies(await login())[REFRESH_COOKIE].value;
      const res = await http()
        .post('/auth/refresh')
        .set('Cookie', asCookie(REFRESH_COOKIE, first))
        .expect(200);
      const next = cookies(res);
      expect(next[REFRESH_COOKIE].value).not.toBe(first);
      expect(next[ACCESS_COOKIE].value).toBeTruthy();
      expect(await tokens.countDocuments()).toBe(1); // old one gone, new one stored
    });

    it('reusing a consumed refresh token → 401, revokes every session, clears cookies', async () => {
      const first = cookies(await login())[REFRESH_COOKIE].value;
      const rotated = cookies(
        await http()
          .post('/auth/refresh')
          .set('Cookie', asCookie(REFRESH_COOKIE, first))
          .expect(200),
      )[REFRESH_COOKIE].value;

      const replay = await http()
        .post('/auth/refresh')
        .set('Cookie', asCookie(REFRESH_COOKIE, first))
        .expect(401);
      expect(cookies(replay)[REFRESH_COOKIE].value).toBe(''); // cleared
      expect(await tokens.countDocuments()).toBe(0);
      // the legitimate, newer token is now dead too
      await http()
        .post('/auth/refresh')
        .set('Cookie', asCookie(REFRESH_COOKIE, rotated))
        .expect(401);
    });

    it.each([
      ['missing', () => undefined],
      [
        'access token used as refresh',
        () =>
          jwt.sign({ sub: 'admin', role: 'admin' }, { secret: ACCESS_SECRET }),
      ],
      [
        'expired',
        () =>
          jwt.sign(
            { sub: 'admin' },
            { secret: REFRESH_SECRET, expiresIn: -10, jwtid: 'x' },
          ),
      ],
      ['no jti', () => jwt.sign({ sub: 'admin' }, { secret: REFRESH_SECRET })],
    ])('%s → 401', async (_name, make) => {
      const token = make();
      const req = http().post('/auth/refresh');
      if (token) req.set('Cookie', asCookie(REFRESH_COOKIE, token));
      await req.expect(401);
    });
  });

  describe('logout', () => {
    it('clears cookies and kills the refresh token', async () => {
      const refresh = cookies(await login())[REFRESH_COOKIE].value;
      const res = await http()
        .post('/auth/logout')
        .set('Cookie', asCookie(REFRESH_COOKIE, refresh))
        .expect(204);
      expect(cookies(res)[ACCESS_COOKIE].value).toBe('');
      expect(cookies(res)[REFRESH_COOKIE].value).toBe('');
      expect(await tokens.countDocuments()).toBe(0);
      await http()
        .post('/auth/refresh')
        .set('Cookie', asCookie(REFRESH_COOKIE, refresh))
        .expect(401);
    });

    it('without a session is still 204', async () => {
      await http().post('/auth/logout').expect(204);
    });
  });
});
