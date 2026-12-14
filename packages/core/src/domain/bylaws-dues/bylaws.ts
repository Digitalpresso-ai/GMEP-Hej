/**
 * 정관의 한 판. 개정할 때마다 새 판을 추가하고 이전 판은 지우지 않는다.
 * 최신 판은 version이 가장 큰 판이다.
 */
export interface BylawsRevision {
  /** 1부터 1씩 증가한다. */
  readonly version: number;
  /** 정관 전문 */
  readonly text: string;
  /** 제정·개정 내역 표기. 예: '2026.12.14 제정'. 값이 없으면 속성이 없다. */
  readonly revisionNote?: string;
  readonly revisedAt: Date;
  /** 개정한 관리자의 회원 ID. 초기값으로 넣은 판과 그 관리자가 탈퇴한 판은 null */
  readonly revisedBy: string | null;
}

export interface ReviseBylawsInput {
  readonly text: string;
  readonly revisionNote?: string;
  readonly revisedAt: Date;
  readonly revisedBy: string;
}

/** 최신 판 다음 번호의 판을 만든다. 저장소는 같은 번호가 이미 있으면 Conflict를 발생시킨다(동시 개정). */
export function nextBylawsRevision(latest: BylawsRevision | null, input: ReviseBylawsInput): BylawsRevision {
  const revision: BylawsRevision = {
    version: (latest?.version ?? 0) + 1,
    text: input.text,
    revisedAt: input.revisedAt,
    revisedBy: input.revisedBy,
    ...(input.revisionNote === undefined ? {} : { revisionNote: input.revisionNote }),
  };
  return revision;
}

export interface BylawsChapter {
  readonly type: 'chapter';
  /** '제3장'의 3. 부칙은 null */
  readonly number: number | null;
  /** '총칙', '부칙' */
  readonly title: string;
}

export interface BylawsArticle {
  readonly type: 'article';
  /** '제9조의2'의 9 */
  readonly number: number;
  /** '제9조의2'의 2. 없으면 null */
  readonly subNumber: number | null;
  /** '제9조', '제9조의2' */
  readonly heading: string;
  /** 괄호 안의 조 제목. 없으면 빈 문자열 */
  readonly title: string;
  /** 제목 뒤의 본문과 다음 장·조 전까지의 줄. 앞뒤 빈 줄은 뺀다. */
  readonly body: string;
}

/** 첫 장·조 앞의 줄, 또는 장 제목과 첫 조 사이의 줄(부칙의 항목 등). 한 줄이 한 문단이다. */
export interface BylawsParagraph {
  readonly type: 'paragraph';
  readonly body: string;
}

export type BylawsBlock = BylawsChapter | BylawsArticle | BylawsParagraph;

const chapterPattern = /^제\s*(\d+)\s*장(?=$|\s)\s*(.*)$/;
const supplementaryPattern = /^부\s*칙(?=$|\s)\s*(.*)$/;
// '제18조의 비밀유지 …'처럼 문장 속에서 조를 가리키는 줄을 조 제목으로 읽지 않도록, '조' 뒤에 공백·괄호·줄 끝을 요구한다.
const articlePattern = /^제\s*(\d+)\s*조(?:의\s*(\d+))?(?=$|\s|\(|【)\s*(?:\(([^)]*)\)|【([^】]*)】)?\s*(.*)$/;

function trimBlankLines(lines: readonly string[]): string {
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start]!.trim() === '') start += 1;
  while (end > start && lines[end - 1]!.trim() === '') end -= 1;
  return lines.slice(start, end).join('\n');
}

/**
 * 정관 전문을 장·조로 나눈다(시안의 parseLaw). '제1장 총칙', '부칙', '제1조(명칭) …' 형식의 줄이 기준이다.
 * 목차는 chapter·article 블록으로, 조항 검색은 filterBylaws로 만든다.
 */
export function parseBylaws(text: string): BylawsBlock[] {
  const blocks: BylawsBlock[] = [];
  let article: { number: number; subNumber: number | null; heading: string; title: string; lines: string[] } | null = null;

  const closeArticle = () => {
    if (article === null) return;
    const { lines, ...rest } = article;
    blocks.push({ type: 'article', ...rest, body: trimBlankLines(lines) });
    article = null;
  };

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const chapter = chapterPattern.exec(line);
    const supplementary = chapter ? null : supplementaryPattern.exec(line);
    const articleMatch = chapter || supplementary ? null : articlePattern.exec(line);

    if (chapter) {
      closeArticle();
      blocks.push({ type: 'chapter', number: Number(chapter[1]), title: chapter[2]!.trim() });
    } else if (supplementary) {
      closeArticle();
      const rest = supplementary[1]!.trim();
      blocks.push({ type: 'chapter', number: null, title: rest ? `부칙 ${rest}` : '부칙' });
    } else if (articleMatch) {
      closeArticle();
      const number = Number(articleMatch[1]);
      const subNumber = articleMatch[2] === undefined ? null : Number(articleMatch[2]);
      article = {
        number,
        subNumber,
        heading: subNumber === null ? `제${number}조` : `제${number}조의${subNumber}`,
        title: (articleMatch[3] ?? articleMatch[4] ?? '').trim(),
        lines: [articleMatch[5] ?? ''],
      };
    } else if (article !== null) {
      article.lines.push(raw.replace(/\s+$/, ''));
    } else if (line !== '') {
      blocks.push({ type: 'paragraph', body: line });
    }
  }
  closeArticle();
  return blocks;
}

export function countBylawsArticles(blocks: readonly BylawsBlock[]): number {
  return blocks.filter((block) => block.type === 'article').length;
}

function blockText(block: BylawsBlock): string {
  if (block.type === 'chapter') return block.title;
  if (block.type === 'article') return `${block.heading} ${block.title} ${block.body}`;
  return block.body;
}

/**
 * 검색어가 들어 있는 조·문단만 남긴다(대소문자 무시). 장 제목은 장 제목이 검색어와 맞거나
 * 그 장 안에 남은 블록이 있을 때만 남긴다. 검색어가 비어 있으면 전부 돌려준다.
 */
export function filterBylaws(blocks: readonly BylawsBlock[], query: string): BylawsBlock[] {
  const needle = query.trim().toLowerCase();
  if (needle === '') return [...blocks];
  const matches = (block: BylawsBlock) => blockText(block).toLowerCase().includes(needle);

  const result: BylawsBlock[] = [];
  let pendingChapter: BylawsChapter | null = null;
  for (const block of blocks) {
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
