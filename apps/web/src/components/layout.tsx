import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { cx } from './cx';

/** 시안 .wrap: 최대 1240px, 좌우 여백 clamp(16px,4vw,40px). */
export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('mx-auto max-w-[1240px] px-[clamp(16px,4vw,40px)]', className)}>{children}</div>;
}

/** 시안 .wrap.page: 화면 본문. 위 clamp(28px,4vw,48px), 아래 72px. */
export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <Container className={cx('pt-[clamp(28px,4vw,48px)] pb-[72px]', className)}>{children}</Container>;
}

export type PageHeaderProps = {
  title: ReactNode;
  description?: ReactNode;
  /** 오른쪽 동작 버튼(시안의 '소식 추가', '사진 올리기' 등) */
  actions?: ReactNode;
};

/** 시안 .page-h: 화면 제목(h2) + 설명 + 동작 버튼. */
export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="mb-[22px] flex flex-wrap items-end justify-between gap-4">
      <div>
        <h2 className="text-[clamp(26px,4vw,38px)] font-extrabold">{title}</h2>
        {description ? <p className="mt-2 text-mute">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export type SectionHeaderProps = {
  title: ReactNode;
  /** 오른쪽 '전체 보기' 링크 */
  link?: { to: string; label: string };
  /** 링크 대신 오른쪽에 둘 요소(관리 화면의 회비 월 선택 등) */
  aside?: ReactNode;
};

/** 시안 .sec-h: 구역 제목(h3) + 오른쪽 링크. 아래 1.5px 진한 선. */
export function SectionHeader({ title, link, aside }: SectionHeaderProps) {
  return (
    <div className="mb-1 flex items-baseline justify-between gap-3 border-b-[1.5px] border-ink pb-2.5">
      <h3 className="text-[22px] font-extrabold">{title}</h3>
      {link ? (
        <Link to={link.to} className="text-[14px] font-semibold text-brick no-underline">
          {link.label}
        </Link>
      ) : null}
      {aside}
    </div>
  );
}

/** 시안 .rule: 왼쪽 6px 벽돌색 선이 있는 운영 원칙 안내. 600px 이하에서 세로로 놓는다. */
export function RuleNotice({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div className="mb-[18px] flex flex-col items-start gap-1 rounded-[10px] border-[1.5px] border-l-[6px] border-line border-l-brick bg-panel px-[18px] py-3.5 text-[15px] min-[601px]:flex-row min-[601px]:gap-3.5">
      <b className="whitespace-nowrap">{title}</b>
      <span>{children}</span>
    </div>
  );
}

export type LockPanelProps = {
  title: ReactNode;
  description?: ReactNode;
  /** 오른쪽 버튼. 어두운 바탕이므로 Button에 onInk를 준다. */
  actions?: ReactNode;
};

/** 시안 .lock: 진한 바탕의 안내 상자(승인 동문 전용 화면 안내). */
export function LockPanel({ title, description, actions }: LockPanelProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-ink p-[clamp(22px,4vw,40px)] text-bg">
      <div>
        <h3 className="text-[24px] font-bold">{title}</h3>
        {description ? <p className="mt-1.5 opacity-80">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}
