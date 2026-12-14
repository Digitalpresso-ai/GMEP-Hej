import type { BylawsBlock } from '@gmep-hej/contracts';

/** 화면의 한 블록. id는 목차에서 본문으로 이동할 때 쓰는 요소 ID다. */
export type ShownBlock = BylawsBlock & { id: string };

function blockText(block: BylawsBlock): string {
  if (block.type === 'chapter') return block.title;
  if (block.type === 'article') return `${block.heading} ${block.title} ${block.body}`;
  return block.body;
}

/** 장 제목. 부칙은 번호가 없다. 예: '제1장 총칙', '부칙' */
export function chapterLabel(block: Extract<BylawsBlock, { type: 'chapter' }>): string {
  return block.number === null ? block.title : `제${block.number}장 ${block.title}`;
}

/**
 * core의 filterBylaws와 같은 규칙: 검색어가 든 조·문단만 남기고(대소문자 무시), 장 제목은 제목이 맞거나
 * 그 장 안에 남은 블록이 있을 때만 남긴다. 검색어가 비어 있으면 전부 돌려준다.
 */
export function filterBlocks(blocks: readonly BylawsBlock[], query: string): ShownBlock[] {
  const withIds = blocks.map((block, index) => ({ ...block, id: `bylaws-${index}` }));
  const needle = query.trim().toLowerCase();
  if (needle === '') return withIds;
  const matches = (block: BylawsBlock) => blockText(block).toLowerCase().includes(needle);

  const result: ShownBlock[] = [];
  let pendingChapter: ShownBlock | null = null;
  for (const block of withIds) {
    if (block.type === 'chapter') {
      pendingChapter = null;
      if (matches(block)) result.push(block);
      else pendingChapter = block;
      continue;
    }
    if (!matches(block)) continue;
    if (pendingChapter !== null) {
      result.push(pendingChapter);
      pendingChapter = null;
    }
    result.push(block);
  }
  return result;
}

export type TextPart = { text: string; hit: boolean };

/** 검색어와 맞는 부분(대소문자 무시)을 hit로 나눈다. 화면은 hit 부분을 <mark>로 감싼다. */
export function splitHighlight(text: string, query: string): TextPart[] {
  const needle = query.trim().toLowerCase();
  if (needle === '') return [{ text, hit: false }];
  const lower = text.toLowerCase();
  const parts: TextPart[] = [];
  let from = 0;
  for (let at = lower.indexOf(needle); at !== -1; at = lower.indexOf(needle, from)) {
    if (at > from) parts.push({ text: text.slice(from, at), hit: false });
    parts.push({ text: text.slice(at, at + needle.length), hit: true });
    from = at + needle.length;
  }
  if (from < text.length) parts.push({ text: text.slice(from), hit: false });
  return parts;
}
