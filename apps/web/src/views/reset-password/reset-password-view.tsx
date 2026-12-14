import { Page, PageHeader } from '../../components/layout';

export function ResetPasswordView() {
  return (
    <Page>
      <PageHeader
        title="비밀번호 재설정"
        description="가입한 이메일로 재설정 링크를 보내 드립니다. 메일의 링크를 열면 새 비밀번호를 정할 수 있습니다."
      />
    </Page>
  );
}
