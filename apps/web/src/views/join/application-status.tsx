import type { MeResponse } from '@gmep-hej/contracts';
import { RuleNotice } from '../../components/layout';

/** 가입 화면 맨 위에 보여 주는 내 신청 상태 안내. */
export function ApplicationStatus({ me }: { me: MeResponse }) {
  if (me.status === 'rejected') {
    return (
      <RuleNotice title="가입 신청이 반려되었습니다">
        신청 내용을 고쳐 저장한 뒤 운영진에게 다시 확인을 요청해 주세요. 궁금한 점은 운영진에게 문의해 주세요.
      </RuleNotice>
    );
  }
  if (me.role === 'pending') {
    return (
      <RuleNotice title="가입 승인을 기다리고 있습니다">
        운영진이 확인한 뒤 승인하면 메일로 알려 드립니다. 승인 전까지 신청 내용은 언제든 고칠 수 있습니다.
      </RuleNotice>
    );
  }
  return (
    <RuleNotice title="승인된 동문입니다">
      고친 내용은 저장하는 즉시 동문수첩에 반영됩니다. 원하지 않는 항목은 비워 두세요.
    </RuleNotice>
  );
}
