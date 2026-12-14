import { randomUUID } from 'node:crypto';
import { TEST_ADMIN } from './auth-fixtures';

// Runs before every test file, so ConfigModule validates a known env on import.
process.env.NODE_ENV = 'test';
process.env.CLIENT_URL = 'http://localhost:3000';
process.env.TMDB_API_KEY = 'test-tmdb-key-0123456789';
process.env.ADMIN_EMAIL = TEST_ADMIN.email;
process.env.ADMIN_PASSWORD_HASH = process.env.TEST_ADMIN_PASSWORD_HASH;
process.env.JWT_ACCESS_SECRET = 'test-access-secret-0123456789abcdef';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-0123456789abcdef';
process.env.INTERNAL_API_TOKEN = 'test-internal-token-0123456789abcdef';
process.env.NEXSTREAM_API_KEY = 'test-nexstream-key-0123456789abcdef';
process.env.ALLOWED_LINK_HOSTS = 'drive.google.com, mega.nz,pixeldrain.com';
// Fresh database per test file so parallel files never share state.
process.env.MONGODB_URI = `${process.env.MONGO_TEST_BASE_URI}t_${randomUUID().slice(0, 8)}`;
