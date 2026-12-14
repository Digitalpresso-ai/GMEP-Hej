import type { MeResponse } from '@gmep-hej/contracts';
import { EmptyState } from '../../components/empty-state';
import { Page, PageHeader } from '../../components/layout';
import { useSession } from '../../session/session';
import { ApplicationEditor } from './application-editor';
import { ApplicationStatus } from './application-status';
import { SignupForm } from './signup-form';

function headerOf(me: MeResponse): { title: string; description: string } {
  if (me.role === 'anon') {
    return {
      title: '회원가입',
      description:
        '가입 신청 후 운영진이 승인하면 동문수첩에 올라갑니다. 입력한 정보는 승인된 동문에게 공개되니, 원하지 않는 항목은 비워 두세요.',
    };
  }
  if (me.role === 'pending') {
    return { title: '신청 내용 수정', description: '가입 신청서를 확인하고 고칠 수 있습니다.' };
  }
  return { title: '내 정보 수정', description: '동문수첩에 보이는 내 프로필과 사진을 고칠 수 있습니다.' };
}

/**
 * 가입 상태 버튼이 모두 이 화면으로 온다. 비로그인에게는 가입 폼을,
 * 로그인한 회원에게는 신청 상태와 내 신청서(프로필·사진·비밀번호) 수정 화면을 보여 준다.
 */
export function JoinView() {
  const { state, me } = useSession();
  const header = headerOf(me);
  return (
    <Page>
      <PageHeader title={header.title} description={header.description} />
      {state === 'loading' ? (
        <EmptyState>로그인 정보를 확인하는 중…</EmptyState>
      ) : me.role === 'anon' ? (
        <SignupForm />
      ) : (
        <>
          <ApplicationStatus me={me} />
          <ApplicationEditor />
        </>
      )}
    </Page>
  );
}
