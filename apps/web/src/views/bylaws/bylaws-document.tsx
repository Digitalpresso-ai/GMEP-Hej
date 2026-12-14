import type { BylawsResponse } from '@gmep-hej/contracts';
import { useMemo } from 'react';
import { chapterLabel, filterBlocks, splitHighlight } from './bylaws-filter';

const dateFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** 'YYYY-MM-DD'(한국 시각) */
export function formatRevisedDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : dateFormat.format(date);
}

/** 본문은 텍스트 노드로만 넣는다. 검색어와 맞는 부분만 <mark>로 감싼다. */
function Highlighted({ text, query }: { text: string; query: string }) {
  return (
    <>
      {splitHighlight(text, query).map((part, index) =>
        part.hit ? (
          <mark key={index} className="rounded-[2px] bg-mark text-inherit">
            {part.text}
          </mark>
        ) : (
          part.text
        ),
      )}
    </>
  );
}

function scrollToBlock(id: string) {
  document.getElementById(id)?.scrollIntoView?.({ behavior: 'smooth' });
}

export type BylawsDocumentProps = { bylaws: BylawsResponse; query: string };

/** 시안 .law: 왼쪽 목차와 오른쪽 본문. 820px 이하에서는 목차가 본문 위 가로 칩 줄이 된다. */
export function BylawsDocument({ bylaws, query }: BylawsDocumentProps) {
  const shown = useMemo(() => filterBlocks(bylaws.blocks, query), [bylaws.blocks, query]);
  const tocLink =
    'block py-[5px] text-[14px] text-mute no-underline hover:text-brick max-[820px]:flex-none max-[820px]:rounded-full max-[820px]:border max-[820px]:border-line max-[820px]:bg-panel max-[820px]:px-3 max-[820px]:py-1.5';

  return (
    <div className="grid grid-cols-[260px_minmax(0,1fr)] gap-[clamp(20px,4vw,48px)] max-[820px]:grid-cols-[minmax(0,1fr)]">
      <nav
        aria-label="정관 목차"
        className="sticky top-[76px] max-h-[calc(100vh-96px)] self-start overflow-auto border-l-[3px] border-ink pl-3.5 max-[820px]:static max-[820px]:flex max-[820px]:max-h-none max-[820px]:gap-1.5 max-[820px]:overflow-x-auto max-[820px]:border-l-0 max-[820px]:pl-0"
      >
        {shown.map((block) =>
          block.type === 'paragraph' ? null : (
            <a
              key={block.id}
              href={`#${block.id}`}
              onClick={(event) => {
                event.preventDefault();
                scrollToBlock(block.id);
              }}
              className={
                block.type === 'chapter'
                  ? `${tocLink} mt-2.5 font-extrabold text-ink max-[820px]:mt-0`
                  : tocLink
              }
            >
              {block.type === 'chapter' ? chapterLabel(block) : `${block.heading} ${block.title}`}
            </a>
          ),
        )}
      </nav>
      <article className="rounded-xl border-[1.5px] border-ink bg-panel p-[clamp(20px,4vw,44px)]">
        <div className="mb-2.5 flex flex-wrap gap-x-5 gap-y-2 border-b border-line pb-3.5 text-[14px] text-mute">
          <span>{bylaws.revisionNote ?? ''}</span>
          <span>최종 수정 {formatRevisedDate(bylaws.revisedAt)}</span>
          <span>{bylaws.articleCount}개 조항</span>
        </div>
        {shown.length === 0 ? <p className="text-mute">검색 결과가 없습니다.</p> : null}
        {shown.map((block) => {
          if (block.type === 'chapter') {
            return (
              <h3
                key={block.id}
                id={block.id}
                className="mt-[30px] mb-1.5 border-t-[1.5px] border-ink pt-2.5 text-[20px] font-bold"
              >
                {block.number === null ? null : `제${block.number}장 `}
                <Highlighted text={block.title} query={query} />
              </h3>
            );
          }
          if (block.type === 'article') {
            return (
              <section key={block.id} id={block.id} className="border-b border-line py-3.5" aria-label={block.heading}>
                <h4 className="mb-1.5 text-[16px] font-bold">
                  <b className="text-brick">
                    <Highlighted text={block.heading} query={query} />
                  </b>{' '}
                  <Highlighted text={block.title} query={query} />
                </h4>
                <div className="max-w-[68ch] whitespace-pre-wrap">
                  <Highlighted text={block.body.trim()} query={query} />
                </div>
              </section>
            );
          }
          return (
            <p key={block.id} id={block.id} className="whitespace-pre-wrap">
              <Highlighted text={block.body} query={query} />
            </p>
          );
        })}
      </article>
    </div>
  );
}
