import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { TEST_ADMIN } from './auth-fixtures';

declare global {
  var __MONGO__: MongoMemoryServer | undefined;
}

// One in-memory mongod and one bcrypt hash for the whole run; workers inherit the env vars.
export default async function globalSetup(): Promise<void> {
  const mongo = await MongoMemoryServer.create();
  globalThis.__MONGO__ = mongo;
  process.env.MONGO_TEST_BASE_URI = mongo.getUri();
  process.env.TEST_ADMIN_PASSWORD_HASH = await bcrypt.hash(
    TEST_ADMIN.password,
    12,
  );
}
