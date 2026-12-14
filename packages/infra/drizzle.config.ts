import { defineConfig } from 'drizzle-kit';

// generate는 접속 없이 동작한다. migrate·push처럼 DB에 접속하는 명령만 DATABASE_URL을 쓴다.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema/index.ts',
  out: './src/db/migrations',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? '',
  },
});
