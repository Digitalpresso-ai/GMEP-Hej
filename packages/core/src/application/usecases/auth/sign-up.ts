import { Conflict, Validation } from '../../../domain/errors';
import {
  createPendingMember,
  normalizeEmail,
  pickOptionalFields,
  type MemberProfileFields,
  type MemberStatus,
} from '../../../domain/member';
import { authorize } from '../../../domain/policy';
import type { AuthSession } from '../../ports/auth-gateway';
import type { UseCase, UseCaseDependencies } from '../types';

export const signUpAction = 'auth.signUp' as const;

export type SignUpDeps = Pick<UseCaseDependencies, 'members' | 'cohorts' | 'auth' | 'clock'>;

export interface SignUpInput extends MemberProfileFields {
  readonly email: string;
  readonly password: string;
  /** 개인정보 수집·이용 동의. true가 아니면 Validation. */
  readonly consent: boolean;
}

export interface SignUpOutput {
  readonly memberId: string;
  readonly status: MemberStatus;
  /** 가입 직후 로그인한 세션. API가 쿠키로 보관한다. */
  readonly session: AuthSession;
}

export const duplicateEmailMessage = '이미 가입한 이메일입니다.';

/**
 * 이메일 정규화 → 기수 확인 → 인증 계정 생성 → 승인 대기 회원 저장 → 로그인.
 * 회원 저장이 실패하면 방금 만든 인증 계정을 삭제한다. 남겨 두면 같은 이메일로 다시 가입할 수 없다.
 */
export function createSignUp(deps: SignUpDeps): UseCase<SignUpInput, SignUpOutput> {
  return {
    action: signUpAction,
    async execute(viewer, input) {
      authorize(viewer, signUpAction);
      if (input.consent !== true) {
        throw new Validation(undefined, [{ path: 'consent', message: '개인정보 수집·이용에 동의해야 가입할 수 있습니다.' }]);
      }
      const email = normalizeEmail(input.email);
      if ((await deps.cohorts.findById(input.cohortId)) === null) {
        throw new Validation(undefined, [{ path: 'cohortId', message: '기수를 다시 선택해 주세요.' }]);
      }
      if ((await deps.members.findByEmail(email)) !== null) throw new Conflict(duplicateEmailMessage);

      const { accountId } = await deps.auth.signUp({ email, password: input.password });
      const now = deps.clock.now();
      const member = createPendingMember({
        ...pickOptionalFields(input),
        id: accountId,
        name: input.name,
        cohortId: input.cohortId,
        email,
        consentAt: now,
        createdAt: now,
      });
      try {
        await deps.members.save(member);
      } catch (error) {
        try {
          await deps.auth.deleteAccount(accountId);
        } catch {
          // 정리 실패보다 원래 오류(예: 같은 이메일의 동시 가입으로 인한 Conflict)를 호출한 쪽에 알린다.
        }
        throw error;
      }

      const { session } = await deps.auth.signIn({ email, password: input.password });
      return { memberId: member.id, status: member.status, session };
    },
  };
}
