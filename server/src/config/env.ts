import { z } from 'zod';

/** Non-empty, no whitespace, and not the untouched .env.example placeholder. */
const secret = (min: number) =>
  z
    .string()
    .min(min)
    .regex(/^\S+$/, 'must not contain whitespace')
    .refine(
      (v) => !v.startsWith('replace-with'),
      'still the .env.example placeholder',
    );

const HOSTNAME =
  /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

// Each later step adds the vars it actually reads.
export const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'production', 'test'])
      .default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    CLIENT_URL: z
      .url({ protocol: /^https?$/ })
      .refine((v) => URL.canParse(v) && new URL(v).origin === v, {
        message:
          'must be a bare origin like https://example.com (no path or trailing slash)',
      }),
    MONGODB_URI: z
      .string()
      .regex(/^mongodb(\+srv)?:\/\/\S+$/, 'must be a mongodb:// URI'),
    TMDB_API_KEY: secret(16),
    /** NexStream embed API key (domain-locked, from https://api.codespecters.com). Server only. */
    NEXSTREAM_API_KEY: secret(16),
    /** Default country for "where to stream" (ISO 3166-1 alpha-2); viewers can switch per page. */
    WATCH_REGION: z
      .string()
      .regex(/^[A-Z]{2}$/, 'must be a 2-letter country code like US')
      .default('US'),
    /** Reverse-proxy hops in front of the API. Browsers always arrive via the Next.js /api rewrite, so ≥ 1;
     * 0 would put every visitor in one rate-limit bucket. */
    TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(1),

    ADMIN_EMAIL: z.email().transform((v) => v.toLowerCase()),
    ADMIN_PASSWORD_HASH: z
      .string()
      .regex(
        /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/,
        'must be a bcrypt hash (run: npm run hash-password)',
      )
      .refine((v) => Number(v.split('$')[2]) >= 12, 'bcrypt cost must be ≥ 12'),
    JWT_ACCESS_SECRET: secret(32),
    JWT_REFRESH_SECRET: secret(32),
    /** Shared with the Next.js server; its server-side fetches skip per-IP throttling. */
    INTERNAL_API_TOKEN: secret(32),
    /** Comma-separated hostnames cloud links may point to (exact match). */
    ALLOWED_LINK_HOSTS: z
      .string()
      .transform((v) =>
        v
          .split(',')
          .map((h) => h.trim().toLowerCase())
          .filter(Boolean),
      )
      .pipe(
        z
          .array(
            z.string().regex(HOSTNAME, 'each entry must be a bare hostname'),
          )
          .min(1, 'list at least one host'),
      ),
  })
  .refine((e) => e.JWT_ACCESS_SECRET !== e.JWT_REFRESH_SECRET, {
    path: ['JWT_REFRESH_SECRET'],
    message: 'must differ from JWT_ACCESS_SECRET',
  })
  // Auth cookies are always Secure: browsers drop them on http origins other than localhost,
  // so an http production site could never log in. Fail at boot instead.
  .refine(
    (e) =>
      e.NODE_ENV !== 'production' ||
      e.CLIENT_URL.startsWith('https://') ||
      ['localhost', '127.0.0.1'].includes(new URL(e.CLIENT_URL).hostname),
    {
      path: ['CLIENT_URL'],
      message: 'must be https in production (auth cookies are Secure)',
    },
  );

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    // prettifyError names the bad keys, never their values (no secret leaks in boot logs)
    throw new Error(`Invalid environment:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
