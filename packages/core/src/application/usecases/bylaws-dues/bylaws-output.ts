import { countBylawsArticles, parseBylaws, type BylawsBlock, type BylawsRevision } from '../../../domain/bylaws-dues/bylaws';

/** 정관 화면에 쓰는 한 판. 장·조로 나눈 블록과 조항 수를 함께 돌려준다. 개정 내역 표기가 없으면 속성이 없다. */
export interface BylawsOutput {
  readonly version: number;
  readonly text: string;
  readonly revisionNote?: string;
  readonly revisedAt: Date;
  readonly blocks: BylawsBlock[];
  readonly articleCount: number;
}

export function toBylawsOutput(revision: BylawsRevision): BylawsOutput {
  const blocks = parseBylaws(revision.text);
  return {
    version: revision.version,
    text: revision.text,
    revisedAt: revision.revisedAt,
    blocks,
    articleCount: countBylawsArticles(blocks),
    ...(revision.revisionNote !== undefined && { revisionNote: revision.revisionNote }),
  };
}
