import type { HomeNews, NewsItem } from '@gmep-hej/contracts';
import { IconButton } from '../../components/button';
import { cx } from '../../components/cx';
import { dotDate, newsKindText, safeHttpsUrl } from './news-labels';

export type NewsRowProps = {
  item: HomeNews | NewsItem;
  /** 홈 목록: 요약과 수정 버튼 없이 좁게 그린다(시안 #homeNews). */
  compact?: boolean;
  onEdit?: () => void;
};

/** 시안 .prow: 날짜·종류 | 제목·매체·금액·관련 동문·요약 | 수정 */
export function NewsRow({ item, compact = false, onEdit }: NewsRowProps) {
  const url = safeHttpsUrl(item.url);
  return (
    <li
      className={cx(
        'grid items-start gap-4 border-t border-line first:border-t-0',
        compact
          ? 'grid-cols-[96px_minmax(0,1fr)] py-4'
          : 'grid-cols-[minmax(0,1fr)_auto] px-5 py-[18px] min-[601px]:grid-cols-[120px_minmax(0,1fr)_auto]',
      )}
    >
      <div
        className={cx(
          'pt-0.5 text-[14px] font-bold text-mute',
          !compact && 'col-span-full flex items-center gap-2.5 min-[601px]:col-span-1 min-[601px]:block',
        )}
      >
        {dotDate(item.date)}
        {compact ? null : <br className="hidden min-[601px]:block" />}
        {compact ? <br /> : null}
        <span
          className={cx(
            'inline-block rounded px-2 py-0.5 text-[12px] text-brick-ink',
            item.kind === 'press' ? 'bg-press' : 'bg-brick',
            compact ? 'mt-1.5' : 'min-[601px]:mt-1.5',
          )}
        >
          {newsKindText[item.kind].label}
        </span>
      </div>
      <div>
        <h4 className={cx('leading-[1.35] font-bold', compact ? 'text-[16px]' : 'text-[18px]')}>
          {url ? (
            <a href={url} target="_blank" rel="noopener noreferrer" className="text-ink no-underline hover:underline hover:decoration-brick">
              {item.title}
            </a>
          ) : (
            item.title
          )}
        </h4>
        <div className="mt-1 text-[14px] font-bold">
          {item.source}
          {item.amount ? ` · ${item.amount}` : null}
          {item.relatedMembers ? <span className="font-normal text-mute"> · {item.relatedMembers}</span> : null}
        </div>
        {!compact && item.summary ? <p className="mt-1.5 text-[15px] text-mute">{item.summary}</p> : null}
      </div>
      {compact ? null : onEdit ? (
        <IconButton onClick={onEdit} aria-label={`${item.title} 수정`}>
          수정
        </IconButton>
      ) : (
        <span />
      )}
    </li>
  );
}
