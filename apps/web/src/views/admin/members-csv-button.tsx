import { useState } from 'react';
import { downloadMembersCsv } from '../../api/admin';
import { ApiError } from '../../api/client';
import { Button } from '../../components/button';
import { useToast } from '../../components/toast';
import { failureOf } from '../../forms/validation';
import { useSession } from '../../session/session';

const fallbackFileName = 'gmep-hej-members.csv';

/** 받은 파일을 브라우저의 내려받기로 저장한다. */
export function saveFile(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  // 일부 브라우저는 click 직후 주소를 해제하면 내려받기를 시작하지 못한다.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** 승인 동문 목록(연락처 포함)을 CSV 파일로 내려받는다. */
export function MembersCsvButton() {
  const toast = useToast();
  const { refresh } = useSession();
  const [busy, setBusy] = useState(false);

  async function download() {
    setBusy(true);
    try {
      const { blob, fileName } = await downloadMembersCsv();
      saveFile(blob, fileName ?? fallbackFileName);
      toast('회원 목록을 내려받았습니다');
    } catch (cause) {
      if (cause instanceof ApiError && (cause.code === 'unauthenticated' || cause.code === 'forbidden')) void refresh();
      toast(failureOf(cause).message ?? '내려받지 못했습니다');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button size="sm" disabled={busy} onClick={() => void download()}>
      {busy ? '내려받는 중…' : '회원 목록 내려받기'}
    </Button>
  );
}
