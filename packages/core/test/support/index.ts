// 인메모리 구현, 테스트 데이터 생성 함수, 저장소 계약 테스트를 둔다.
// 다른 패키지의 테스트는 '@gmep-hej/core/test-support'로 import한다. src 코드는 import하지 않는다.
export * from './fixtures';
export * from './policy-table';
export * from './in-memory-repositories';
export * from './repository-contracts';
export * from './fake-ports';
export * from './dependencies';
export * from './call-recorder';
export * from './content-contract-seed';
// 영역별 폴더
export * from './news-coup';
export * from './photos';
export * from './bylaws-dues';
