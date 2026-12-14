import { ButtonLink } from '../../components/button';
import { Page, PageHeader } from '../../components/layout';

export function NotFoundView() {
  return (
    <Page>
      <PageHeader
        title="페이지를 찾을 수 없습니다"
        description="주소가 바뀌었거나 없는 페이지입니다."
        actions={
          <ButtonLink to="/" variant="primary">
            홈으로
          </ButtonLink>
        }
      />
    </Page>
  );
}
