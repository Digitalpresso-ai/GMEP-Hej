import { EmptyState } from '../../components/empty-state';
import { Page, PageHeader } from '../../components/layout';
import { AccessGate } from '../../shell/access-gate';

export function DuesView() {
  return (
    <Page>
      <PageHeader
        title="회비"
        description="월회비를 본회 전용 계좌로 받습니다(정관 제16조·제17조). 승인된 동문에게만 보이는 화면입니다."
      />
      <AccessGate area="dues">
        <EmptyState>불러오는 중…</EmptyState>
      </AccessGate>
    </Page>
  );
}
