// 외부 시스템 포트. 구현은 infra에, 테스트용 구현은 test/support에 둔다.
export type * from './auth-gateway';
export type * from './file-storage';
export type * from './mailer';
export type * from './clock';
export type * from './id-generator';
export type * from './unit-of-work';
