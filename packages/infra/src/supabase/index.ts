// Supabase Auth·Storage로 AuthGateway, FileStorage 포트를 구현한다.
export { createServerClient, type SupabaseConnectionConfig } from './client';
export {
  createSupabaseAuthGateway,
  invalidResetTokenMessage,
  isExpiring,
  resetPasswordPath,
  samePasswordMessage,
  SupabaseAuthGateway,
  weakPasswordMessage,
  type SupabaseAuthGatewayConfig,
  type SupabaseSession,
} from './auth-gateway';
export {
  createSupabaseFileStorage,
  defaultStorageBucket,
  defaultViewUrlExpiresInSeconds,
  SupabaseFileStorage,
  type SupabaseFileStorageConfig,
} from './file-storage';
