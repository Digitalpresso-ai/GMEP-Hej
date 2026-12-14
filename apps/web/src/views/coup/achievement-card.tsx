import type { CoupAchievement } from '@gmep-hej/contracts';
import type { ReactNode } from 'react';
import { Avatar } from '../../components/avatar';
import { cx } from '../../components/cx';
import { dotDate, personLabel, safeHttpsUrl } from '../news/news-labels';

/** 시안 .coup: 성과 한 줄이 크게 적힌 표지 | 날짜·제목·이야기 | 함께한 동문 | 관련 링크·수정 */
export function AchievementCard({ item, actions }: { item: CoupAchievement; actions?: ReactNode }) {
  const photo = safeHttpsUrl(item.photoUrl);
  const url = safeHttpsUrl(item.url);
  const names = [item.partners.map(personLabel).join(', '), item.externalPartners].filter(Boolean).join(' · ');
  return (
    <article className="flex flex-col overflow-hidden rounded-xl border-[1.5px] border-ink bg-panel">
      <div className="relative flex aspect-video items-end bg-brick p-[18px] text-brick-ink">
        {photo ? <img src={photo} alt="" className="absolute inset-0 size-full object-cover" /> : null}
        <b className="relative text-[clamp(22px,3vw,30px)] leading-[1.1] font-extrabold [text-shadow:0_1px_12px_rgb(0_0_0/0.35)]">
          {item.result}
        </b>
      </div>
      <div className="flex flex-1 flex-col gap-2 px-[18px] pt-4 pb-[18px]">
        <div className="text-[13px] font-bold text-mute">{dotDate(item.date)}</div>
        <h4 className="text-[19px] leading-[1.3] font-bold">{item.title}</h4>
        {item.description ? <p className="text-[15px] whitespace-pre-wrap text-mute">{item.description}</p> : null}
        <div className="mt-auto flex flex-wrap items-center gap-2.5 border-t border-line pt-2.5">
          <div className="flex">
            {item.partners.slice(0, 5).map((partner, index) => (
              <Avatar
                key={partner.id}
                name={partner.name}
                photoUrl={partner.photoUrl}
                size={34}
                className={cx('border-2 border-panel', index > 0 && '-ml-2')}
              />
            ))}
          </div>
          <span className="text-[14px] font-semibold">{names}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          {url ? (
            <a href={url} target="_blank" rel="noopener noreferrer" className="text-[14px] font-bold text-brick no-underline">
              관련 링크 보기
            </a>
          ) : (
            <span />
          )}
          {actions}
        </div>
      </div>
    </article>
  );
}
