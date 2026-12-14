import { EmptyState } from '../../components/empty-state';
import { Page, PageHeader } from '../../components/layout';
import { AccessGate } from '../../shell/access-gate';

export function BylawsView() {
  return (
    <Page>
      <PageHeader title="동문회 정관" description="조항별로 읽고, 검색어로 필요한 조항을 바로 찾을 수 있습니다." />
      <AccessGate area="bylaws">
        <EmptyState>아직 게시된 정관이 없습니다.</EmptyState>
      </AccessGate>
    </Page>
  );
}
