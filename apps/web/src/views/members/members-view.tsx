import { Page, PageHeader } from '../../components/layout';
import { AccessGate } from '../../shell/access-gate';
import { JoinButton } from '../../shell/join-button';
import { MemberDirectory } from './member-directory';

export function MembersView() {
  return (
    <Page>
      <PageHeader
        title="동문수첩"
        description="이름·회사·분야·지역으로 찾아보세요. 연락처는 동문회 안에서만 공유합니다."
        actions={<JoinButton />}
      />
      <AccessGate area="members">
        <MemberDirectory />
      </AccessGate>
    </Page>
  );
}
