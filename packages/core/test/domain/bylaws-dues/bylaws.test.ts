import { describe, expect, it } from 'vitest';
import {
  countBylawsArticles,
  filterBylaws,
  nextBylawsRevision,
  parseBylaws,
  type BylawsBlock,
} from '../../../src/domain/bylaws-dues/bylaws';
import { fixtureBylawsText, makeBylawsRevision } from '../../support/bylaws-dues/fixtures';

const revisedAt = new Date('2026-05-01T00:00:00.000Z');

describe('nextBylawsRevision', () => {
  it('판이 없으면 1판, 있으면 다음 번호', () => {
    expect(nextBylawsRevision(null, { text: '본문', revisedAt, revisedBy: 'member-3' })).toEqual({
      version: 1,
      text: '본문',
      revisedAt,
      revisedBy: 'member-3',
    });
    expect(
      nextBylawsRevision(makeBylawsRevision(4), { text: '본문', revisionNote: '개정', revisedAt, revisedBy: 'member-3' }),
    ).toEqual({ version: 5, text: '본문', revisionNote: '개정', revisedAt, revisedBy: 'member-3' });
  });
});

describe('parseBylaws', () => {
  it('장, 조, 조에 이어지는 줄, 부칙의 문단으로 나눈다', () => {
    expect(parseBylaws(fixtureBylawsText)).toEqual<BylawsBlock[]>([
      { type: 'chapter', number: 1, title: '총칙' },
      { type: 'article', number: 1, subNumber: null, heading: '제1조', title: '명칭', body: '본 모임은 테스트 동문회라 칭한다.' },
      { type: 'article', number: 2, subNumber: null, heading: '제2조', title: '목적', body: '본회는 회원 간 교류를 목적으로 한다.' },
      { type: 'chapter', number: 2, title: '재정' },
      {
        type: 'article',
        number: 3,
        subNumber: null,
        heading: '제3조',
        title: '회비',
        body: '회비는 월 단위로 낸다.\n1. 회비는 매월 낸다.\n2. 금액은 총회에서 정한다.',
      },
      { type: 'chapter', number: null, title: '부칙' },
      { type: 'paragraph', body: '1. 본 정관은 공포한 날부터 시행한다.' },
    ]);
  });

  it('제목만 있는 조는 다음 줄들이 본문이 되고, 앞뒤 빈 줄은 뺀다', () => {
    const [, article] = parseBylaws('제1장 임원\n제11조(임원의 직무)\n\n1. 회장은 대표한다.\n\n2. 총무는 회계를 맡는다.\n\n');
    expect(article).toEqual({
      type: 'article',
      number: 11,
      subNumber: null,
      heading: '제11조',
      title: '임원의 직무',
      body: '1. 회장은 대표한다.\n\n2. 총무는 회계를 맡는다.',
    });
  });

  it('제N조의M, 【】 제목, 공백이 섞인 장·조 표기를 읽는다', () => {
    expect(parseBylaws('제 2 장  회원\n제9조의2【휴면회원】 1년 이상 참석하지 않은 회원\n제 10 조 (임원) 회장을 둔다.')).toEqual([
      { type: 'chapter', number: 2, title: '회원' },
      { type: 'article', number: 9, subNumber: 2, heading: '제9조의2', title: '휴면회원', body: '1년 이상 참석하지 않은 회원' },
      { type: 'article', number: 10, subNumber: null, heading: '제10조', title: '임원', body: '회장을 둔다.' },
    ]);
  });

  it('문장 속에서 조를 가리키는 줄은 새 조로 읽지 않는다', () => {
    const blocks = parseBylaws('제9조(제명) 다음의 경우 제명한다.\n제18조의 비밀유지 의무를 위반한 경우');
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({ heading: '제9조', body: '다음의 경우 제명한다.\n제18조의 비밀유지 의무를 위반한 경우' });
  });

  it('첫 장·조 앞의 줄은 문단이고, CRLF 줄바꿈도 읽는다', () => {
    expect(parseBylaws('테스트 동문회 정관\r\n\r\n제1조(명칭) 이름\r\n')).toEqual([
      { type: 'paragraph', body: '테스트 동문회 정관' },
      { type: 'article', number: 1, subNumber: null, heading: '제1조', title: '명칭', body: '이름' },
    ]);
  });

  it('빈 본문은 빈 목록', () => {
    expect(parseBylaws('')).toEqual([]);
    expect(countBylawsArticles(parseBylaws(fixtureBylawsText))).toBe(3);
  });
});

describe('filterBylaws', () => {
  const blocks = parseBylaws(fixtureBylawsText);

  it('검색어가 비면 전부 돌려준다', () => {
    expect(filterBylaws(blocks, '  ')).toEqual(blocks);
  });

  it('검색어가 들어 있는 조와 그 장 제목만 남긴다', () => {
    expect(filterBylaws(blocks, '회비').map((b) => (b.type === 'article' ? b.heading : b.type === 'chapter' ? b.title : b.body))).toEqual([
      '재정',
      '제3조',
    ]);
  });

  it('장 제목이 맞으면 장 제목을 남기고, 조 번호와 문단도 검색한다', () => {
    expect(filterBylaws(blocks, '총칙')).toEqual([blocks[0]]);
    expect(filterBylaws(blocks, '제2조')).toEqual([blocks[0], blocks[2]]);
    expect(filterBylaws(blocks, '시행')).toEqual([blocks[5], blocks[6]]);
  });

  it('대소문자를 구분하지 않는다', () => {
    const english = parseBylaws('제1장 General\n제1조(Name) GMEP club');
    expect(filterBylaws(english, 'gmep')).toHaveLength(2);
  });
});
