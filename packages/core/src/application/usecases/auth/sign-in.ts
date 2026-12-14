import { Unauthenticated, isDomainError } from '../../../domain/errors';
import { normalizeEmail } from '../../../domain/member';
import { authorize } from '../../../domain/policy';
import type { AuthSession } from '../../ports/auth-gateway';
import type { UseCase, UseCaseDependencies } from '../types';
import { toMeOutput, type MeOutput } from './me-output';

export const signInAction = 'auth.signIn' as const;

export type SignInDeps = Pick<UseCaseDependencies, 'members' | 'auth'>;

export interface SignInInput {
  readonly email: string;
  readonly password: string;
}

export interface SignInOutput {
  readonly session: AuthSession;
  readonly me: MeOutput;
}

/** 이메일이 없을 때와 비밀번호가 틀렸을 때 같은 문구를 쓴다. 가입 여부를 알려주지 않는다. */
export const invalidCredentialsMessage = '이메일 또는 비밀번호가 맞지 않습니다.';

export function createSignIn(deps: SignInDeps): UseCase<SignInInput, SignInOutput> {
  return {
    action: signInAction,
    async execute(viewer, input) {
      authorize(viewer, signInAction);
      const email = normalizeEmail(input.email);
      let signedIn;
      try {
        signedIn = await deps.auth.signIn({ email, password: input.password });
      } catch (error) {
        if (isDomainError(error) && error.code === 'unauthenticated') {
          throw new Unauthenticated(invalidCredentialsMessage);
        }
        throw error;
      }

      const member = await deps.members.findById(signedIn.accountId);
      if (member === null) {
        // 가입·탈퇴 도중 실패로 회원 행이 없는 계정. 세션을 남기면 로그인했는데 비로그인으로 보이는 상태가 된다.
        await deps.auth.signOut(signedIn.session);
        throw new Unauthenticated(invalidCredentialsMessage);
      }
      return { session: signedIn.session, me: toMeOutput(member) };
    },
  };
}
