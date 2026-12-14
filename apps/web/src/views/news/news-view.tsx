import { EmptyState } from '../../components/empty-state';
import { Page, PageHeader } from '../../components/layout';
import { AccessGate } from '../../shell/access-gate';

export function NewsView() {
  return (
    <Page>
      <PageHeader
        title="동문 소식"
        description="동문의 언론보도와 투자유치 소식을 기록합니다. 동문끼리 함께 낸 성과는 Co-up에 올려 주세요."
      />
      <AccessGate area="news">
        <EmptyState>아직 등록된 소식이 없습니다.</EmptyState>
      </AccessGate>
    </Page>
  );
}
