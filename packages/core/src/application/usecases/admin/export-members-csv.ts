import { toCalendarDate, type CalendarDate } from '../../../domain/calendar-date';
import type { Member } from '../../../domain/member';
import { authorize } from '../../../domain/policy';
import { cohortLabelOf, loadCohortLabels } from '../members/member-output';
import type { UseCase, UseCaseDependencies } from '../types';
import { toCsv } from './members-csv';

export const exportMembersCsvAction = 'admin.exportMembersCsv' as const;

export type ExportMembersCsvDeps = Pick<UseCaseDependencies, 'members' | 'cohorts' | 'clock'>;

export interface ExportMembersCsvOutput {
  /** BOM으로 시작하는 CSV 본문. 연락처가 들어 있으므로 로그에 기록하지 않는다. */
  readonly csv: string;
  /** 내려받은 날(서비스 시각대). 파일 이름에 쓴다. */
  readonly exportedOn: CalendarDate;
}

export const memberCsvHeader = [
  '이름',
  '기수',
  '회사',
  '직함',
  '분야',
  '지역',
  '이메일',
  '전화',
  '링크',
  '관리자 여부',
  '가입일',
  '승인일',
] as const;

function memberCsvRow(member: Member, labels: ReadonlyMap<string, string>): string[] {
  return [
    member.name,
    cohortLabelOf(labels, member.cohortId),
    member.company ?? '',
    member.title ?? '',
    member.field ?? '',
    member.city ?? '',
    member.email,
    member.phone ?? '',
    member.link ?? '',
    member.isAdmin ? '예' : '아니오',
    toCalendarDate(member.createdAt),
    member.approvedAt === null ? '' : toCalendarDate(member.approvedAt),
  ];
}

/** 승인 동문(관리자 포함)만 가입 순으로 넣는다. 한 줄 소개·회사 소개·협업 역량 같은 긴 글은 넣지 않는다. */
export function createExportMembersCsv(deps: ExportMembersCsvDeps): UseCase<void, ExportMembersCsvOutput> {
  return {
    action: exportMembersCsvAction,
    async execute(viewer) {
      authorize(viewer, exportMembersCsvAction);
      const [members, labels] = await Promise.all([deps.members.listApproved(), loadCohortLabels(deps.cohorts)]);
      return {
        csv: toCsv([memberCsvHeader, ...members.map((member) => memberCsvRow(member, labels))]),
        exportedOn: toCalendarDate(deps.clock.now()),
      };
    },
  };
}
