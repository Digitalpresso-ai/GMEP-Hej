import { EmptyState } from '../../components/empty-state';
import { Page, PageHeader } from '../../components/layout';
import { AccessGate } from '../../shell/access-gate';

export function AdminView() {
  return (
    <Page>
      <PageHeader
        title="관리"
        description="회원가입 신청을 승인하거나 반려하고, 승인된 동문을 관리합니다. 관리자 권한이 있는 운영진에게만 보입니다."
      />
      <AccessGate area="admin">
        <EmptyState>불러오는 중…</EmptyState>
      </AccessGate>
    </Page>
  );
}
