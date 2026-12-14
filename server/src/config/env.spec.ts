import { validateEnv } from './env';

describe('validateEnv', () => {
  const base = {
    CLIENT_URL: 'http://localhost:3000',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/moviebox',
    TMDB_API_KEY: 'abcdef0123456789abcdef0123456789',
    NEXSTREAM_API_KEY: 'nx_test_key_0123456789abcdefghijklmnop',
    ADMIN_EMAIL: 'Admin@Example.com',
    ADMIN_PASSWORD_HASH: `$2b$12$${'a'.repeat(53)}`,
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'b'.repeat(32),
    INTERNAL_API_TOKEN: 'c'.repeat(32),
    ALLOWED_LINK_HOSTS: ' Drive.Google.com , mega.nz,',
  };

  it('production accepts https, or http only on localhost', () => {
    for (const CLIENT_URL of [
      'https://moviebox.example',
      'http://localhost:3000',
    ])
      expect(
        validateEnv({ ...base, NODE_ENV: 'production', CLIENT_URL }).CLIENT_URL,
      ).toBe(CLIENT_URL);
  });

  it('applies defaults and coerces PORT', () => {
    expect(validateEnv(base)).toMatchObject({
      NODE_ENV: 'development',
      PORT: 4000,
      TRUST_PROXY: 1,
      ADMIN_EMAIL: 'admin@example.com', // lower-cased
      ALLOWED_LINK_HOSTS: ['drive.google.com', 'mega.nz'],
    });
    expect(validateEnv({ ...base, PORT: '8080' }).PORT).toBe(8080);
  });

  it.each([
    ['missing CLIENT_URL', { MONGODB_URI: base.MONGODB_URI }],
    ['trailing slash', { ...base, CLIENT_URL: 'http://localhost:3000/' }],
    ['path', { ...base, CLIENT_URL: 'https://a.com/app' }],
    ['non-http scheme', { ...base, CLIENT_URL: 'ftp://a.com' }],
    [
      'http CLIENT_URL in production',
      {
        ...base,
        NODE_ENV: 'production',
        CLIENT_URL: 'http://moviebox.example',
      },
    ],
    ['bad PORT', { ...base, PORT: 'abc' }],
    ['PORT out of range', { ...base, PORT: '70000' }],
    ['bad NODE_ENV', { ...base, NODE_ENV: 'staging' }],
    ['missing MONGODB_URI', { ...base, MONGODB_URI: undefined }],
    ['non-mongo URI', { ...base, MONGODB_URI: 'http://x' }],
    [
      'placeholder TMDB key',
      { ...base, TMDB_API_KEY: 'replace-with-your-tmdb-v3-key' },
    ],
    ['short TMDB key', { ...base, TMDB_API_KEY: 'abc' }],
    ['bad admin email', { ...base, ADMIN_EMAIL: 'admin' }],
    ['plain-text password', { ...base, ADMIN_PASSWORD_HASH: 'hunter2hunter2' }],
    [
      'bcrypt cost 10',
      { ...base, ADMIN_PASSWORD_HASH: `$2b$10$${'a'.repeat(53)}` },
    ],
    ['short JWT secret', { ...base, JWT_ACCESS_SECRET: 'short' }],
    ['identical JWT secrets', { ...base, JWT_REFRESH_SECRET: 'a'.repeat(32) }],
    ['TRUST_PROXY negative', { ...base, TRUST_PROXY: '-1' }],
    ['short internal token', { ...base, INTERNAL_API_TOKEN: 'short' }],
    ['empty host list', { ...base, ALLOWED_LINK_HOSTS: ' , ' }],
    ['host with scheme', { ...base, ALLOWED_LINK_HOSTS: 'https://mega.nz' }],
    ['host with path', { ...base, ALLOWED_LINK_HOSTS: 'mega.nz/x' }],
  ])('rejects %s', (_name, env) => {
    expect(() => validateEnv(env)).toThrow('Invalid environment');
  });

  it('does not echo values in the error', () => {
    let message = '';
    try {
      validateEnv({ ...base, CLIENT_URL: 'secret-value' });
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toContain('CLIENT_URL');
    expect(message).not.toContain('secret-value');
  });
});
