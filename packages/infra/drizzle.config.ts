import { defineConfig } from 'drizzle-kit';

// generate는 접속 없이 동작한다. migrate처럼 DB에 접속하는 명령만 접속 문자열을 쓴다.
// migration은 prepared statement와 긴 트랜잭션을 쓰므로 transaction pooler가 아닌 직접 연결이나
// session pooler 주소를 MIGRATION_DATABASE_URL로 준다. 없으면 DATABASE_URL을 쓴다.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema/index.ts',
  out: './src/db/migrations',
  dbCredentials: {
    url: process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL ?? '',
  },
});
