import { EmptyState } from '../../components/empty-state';
import { Page, PageHeader } from '../../components/layout';
import { AccessGate } from '../../shell/access-gate';

export function PhotosView() {
  return (
    <Page>
      <PageHeader
        title="활동사진"
        description="행사·모임별 앨범으로 정리됩니다. 사진을 올릴 때 행사명을 같게 적으면 같은 앨범에 모입니다."
      />
      <AccessGate area="photos">
        <EmptyState>아직 올린 사진이 없습니다.</EmptyState>
      </AccessGate>
    </Page>
  );
}
