import type { CoupOpportunity, HomeOpportunity } from '@gmep-hej/contracts';
import type { ReactNode } from 'react';
import { cx } from '../../components/cx';
import { dotDate } from '../news/news-labels';
import { coupCategoryLabels, ddayText, recruitStatusLabels } from './coup-labels';

export type OpportunityCardProps = {
  item: CoupOpportunity | HomeOpportunity;
  /** 홈 목록: 오른쪽 글쓴이·관심 영역과 상세 내용 없이 좁게 그린다(시안 #homeOpp). */
  compact?: boolean;
  /** 오른쪽 영역(글쓴이, 관심 표시 버튼, 관심 수) */
  side?: ReactNode;
  /** 아래 동작 줄(공고 보기, 수정) */
  actions?: ReactNode;
};

const statusColor = { open: 'text-ok', formed: 'text-mute', closed: 'text-mute' } as const;

/** 시안 .opp: 사업 유형·모집 상태·D-day·마감일 | 제목·주관기관·규모·찾는 파트너 | 글쓴이·관심 */
export function OpportunityCard({ item, compact = false, side, actions }: OpportunityCardProps) {
  const open = item.recruitStatus === 'open';
  const dday = open ? ddayText(item.daysUntilDeadline) : '';
  const meta = [item.program, item.budget].filter(Boolean).join(' · ');
  const full = compact ? null : (item as CoupOpportunity);
  return (
    <article
      className={cx(
        'grid gap-x-5 gap-y-1.5',
        compact
          ? 'grid-cols-[minmax(0,1fr)] border-b border-line py-3.5'
          : 'grid-cols-[minmax(0,1fr)] rounded-xl border-[1.5px] border-line bg-panel px-[clamp(16px,3vw,24px)] py-[18px] min-[641px]:grid-cols-[minmax(0,1fr)_auto]',
        !open && 'opacity-60',
      )}
    >
      <div className="col-span-full flex flex-wrap items-center gap-1.5 text-[13px] font-bold">
        <span className="rounded bg-ink px-2 py-0.5 text-bg">{coupCategoryLabels[item.category]}</span>
        <span className={cx('rounded border-[1.5px] border-current px-2 py-0.5', statusColor[item.recruitStatus])}>
          {recruitStatusLabels[item.recruitStatus]}
        </span>
        {dday ? <span className="text-brick">{dday}</span> : null}
        {item.deadline ? <span className="font-normal text-mute">마감 {dotDate(item.deadline)}</span> : null}
      </div>
      <div>
        <h4 className={cx('mt-0.5 leading-[1.3] font-bold', compact ? 'text-[16px]' : 'text-[19px]')}>{item.title}</h4>
        {meta ? <div className="text-[14px] text-mute">{meta}</div> : null}
        <p className="mt-2 rounded-lg bg-soft px-3 py-2.5 text-[15px]">
          <b className="mr-1.5 text-brick">찾는 파트너</b>
          {item.partnerWanted}
        </p>
        {full?.ourRole ? (
          <p className="mt-2 text-[15px] whitespace-pre-wrap text-mute">
            <b className="text-ink">우리 쪽 역할</b> {full.ourRole}
          </p>
        ) : null}
        {full?.description ? <p className="mt-2 text-[15px] whitespace-pre-wrap text-mute">{full.description}</p> : null}
      </div>
      {side ? (
        <div className="col-span-1 flex flex-row flex-wrap items-center justify-between gap-2 min-[641px]:col-start-2 min-[641px]:row-span-4 min-[641px]:row-start-2 min-[641px]:flex-col min-[641px]:flex-nowrap min-[641px]:items-end min-[641px]:justify-start">
          {side}
        </div>
      ) : null}
      {actions ? <div className="col-span-full flex flex-wrap justify-start gap-1">{actions}</div> : null}
    </article>
  );
}
