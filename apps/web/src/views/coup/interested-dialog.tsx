import type { CoupInterestedMember, MemberCard } from '@gmep-hej/contracts';
import { useEffect, useState } from 'react';
import { listCoupInterested } from '../../api/news-coup';
import { Button } from '../../components/button';
import { Dialog } from '../../components/dialog';
import { EmptyState } from '../../components/empty-state';
import { FormActions, FormError } from '../../components/field';
import { failureOf, isAbort } from '../../forms/validation';

export type InterestedDialogProps = {
  /** 명단을 볼 글. null이면 닫혀 있다. */
  coup: { id: string; title: string } | null;
  onClose: () => void;
  /** 이름을 누르면 그 동문의 프로필을 연다(연락처는 프로필 상세에 있다). */
  onOpenProfile: (member: MemberCard) => void;
};

/** 프로필 대화상자는 명부 카드 모양을 받으므로, 관심자 항목에서 아는 필드만 채운다. 나머지는 프로필 조회가 채운다. */
export function interestedToCard(member: CoupInterestedMember): MemberCard {
  return {
    id: member.memberId,
    name: member.name,
    cohortId: '',
    cohortLabel: '',
    company: member.company,
    title: member.title,
    field: null,
    city: null,
    offer: null,
    photoUrl: null,
  };
}

/** '함께하고 싶어요'를 누른 동문 명단. 작성자와 관리자에게만 버튼이 보이고, API도 그 둘에게만 명단을 준다. */
export function InterestedDialog({ coup, onClose, onOpenProfile }: InterestedDialogProps) {
  return (
    <Dialog open={coup !== null} onClose={onClose} title="관심 표시한 동문">
      {coup ? <InterestedList key={coup.id} coup={coup} onOpenProfile={onOpenProfile} /> : null}
      <FormActions>
        <Button onClick={onClose}>닫기</Button>
      </FormActions>
    </Dialog>
  );
}

function InterestedList({ coup, onOpenProfile }: { coup: { id: string; title: string }; onOpenProfile: (member: MemberCard) => void }) {
  const [members, setMembers] = useState<CoupInterestedMember[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    listCoupInterested(coup.id, controller.signal).then(setMembers, (cause: unknown) => {
      if (isAbort(cause) || controller.signal.aborted) return;
      setError(failureOf(cause).message);
    });
    return () => controller.abort();
  }, [coup.id]);

  return (
    <>
      <p className="text-mute">{coup.title}</p>
      {members === null ? (
        error ? <FormError>{error}</FormError> : <EmptyState>불러오는 중…</EmptyState>
      ) : members.length === 0 ? (
        <EmptyState>아직 관심 표시가 없습니다.</EmptyState>
      ) : (
        <ul className="mt-2">
          {members.map((member) => (
            <li key={member.memberId} className="border-b border-line">
              <button
                type="button"
                aria-haspopup="dialog"
                className="flex min-h-11 w-full flex-col items-start border-0 bg-transparent py-2 text-left"
                onClick={() => onOpenProfile(interestedToCard(member))}
              >
                <b className="text-[15px]">{member.name}</b>
                <small className="text-[14px] text-mute">{[member.company, member.title].filter(Boolean).join(' · ')}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
