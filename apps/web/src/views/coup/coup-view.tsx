import { EmptyState } from '../../components/empty-state';
import { Page, PageHeader } from '../../components/layout';
import { AccessGate } from '../../shell/access-gate';

export function CoupView() {
  return (
    <Page>
      <PageHeader
        title="Co-up"
        description="정부지원사업, R&D 과제, 컨소시엄·공동입찰, 전시회 공동관, 실증 현장, 해외 진출처럼 혼자보다 같이 들어가면 유리한 일에 함께할 동문을 찾는 곳입니다."
      />
      <AccessGate area="coup">
        <EmptyState>아직 올라온 기회가 없습니다.</EmptyState>
      </AccessGate>
    </Page>
  );
}
