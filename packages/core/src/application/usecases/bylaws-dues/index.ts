// 정관·회비·기수 관리 영역의 유스케이스. 파일 하나에 유스케이스 하나를 두고, 이 파일에서 다시 내보내고 아래 목록에 등록한다.
// 목록에 등록한 유스케이스는 전체 목록(../index.ts의 useCases)과 역할 표 테스트에 자동으로 포함된다.
import type { UseCaseEntry } from '../types';

export const bylawsDuesUseCases: readonly UseCaseEntry[] = [];
