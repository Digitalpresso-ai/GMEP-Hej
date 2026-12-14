import { Button } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { FormActions, FormError } from '../../components/field';

/** 관리 탭을 처음 불러오는 동안과 불러오지 못했을 때의 표시 */
export function LoadState({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  if (!error) return <EmptyState>불러오는 중…</EmptyState>;
  return (
    <div>
      <FormError>{error}</FormError>
      <FormActions>
        <Button onClick={onRetry}>다시 불러오기</Button>
      </FormActions>
    </div>
  );
}
