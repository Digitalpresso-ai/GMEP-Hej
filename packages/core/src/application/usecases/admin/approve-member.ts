import { NotFound } from '../../../domain/errors';
import { approveMember, type Member, type MemberStatus } from '../../../domain/member';
import { authorize } from '../../../domain/policy';
import type { Mail } from '../../ports/mailer';
import type { UseCase, UseCaseConfig, UseCaseDependencies } from '../types';
import { viewerMemberId } from '../viewer-member-id';

export const approveMemberAction = 'admin.approveMember' as const;

export type ApproveMemberDeps = Pick<UseCaseDependencies, 'members' | 'mailer' | 'clock' | 'config'>;

export interface ApproveMemberInput {
  readonly memberId: string;
}

export interface ApproveMemberOutput {
  readonly memberId: string;
  readonly status: MemberStatus;
  readonly approvedAt: Date;
  /** 승인 안내 메일 발송 성공 여부. false여도 승인은 저장되어 있다. */
  readonly mailSent: boolean;
}

/** 본문에는 이름과 서비스 주소만 넣는다. 연락처와 비밀번호는 넣지 않는다. */
export function approvalMail(member: Pick<Member, 'name' | 'email'>, config: UseCaseConfig): Mail {
  return {
    to: member.email,
    subject: '[GMEP Hej 동문회] 가입이 승인되었습니다',
    text: [
      `${member.name}님, GMEP Hej 동문회 가입이 승인되었습니다.`,
      '',
      '아래 주소에서 로그인하면 동문 명부와 소식을 볼 수 있습니다.',
      config.appOrigin,
    ].join('\n'),
  };
}

/** 승인을 저장한 뒤 메일을 보낸다. 메일 발송이 실패해도 승인은 되돌리지 않는다. */
export function createApproveMember(deps: ApproveMemberDeps): UseCase<ApproveMemberInput, ApproveMemberOutput> {
  return {
    action: approveMemberAction,
    async execute(viewer, input) {
      authorize(viewer, approveMemberAction);
      const member = await deps.members.findById(input.memberId);
      if (member === null) throw new NotFound('신청을 찾을 수 없습니다.');
      const approvedAt = deps.clock.now();
      const approved = approveMember(member, { adminId: viewerMemberId(viewer), at: approvedAt });
      await deps.members.save(approved);

      let mailSent = true;
      try {
        await deps.mailer.send(approvalMail(approved, deps.config));
      } catch {
        mailSent = false;
      }
      return { memberId: approved.id, status: approved.status, approvedAt, mailSent };
    },
  };
}
