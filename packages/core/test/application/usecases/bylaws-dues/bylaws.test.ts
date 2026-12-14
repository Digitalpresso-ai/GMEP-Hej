import { describe, expect, it } from 'vitest';
import { createListBylawsRevisions } from '../../../../src/application/usecases/bylaws-dues/list-bylaws-revisions';
import { createReviseBylaws } from '../../../../src/application/usecases/bylaws-dues/revise-bylaws';
import { createViewBylaws } from '../../../../src/application/usecases/bylaws-dues/view-bylaws';
import { Conflict, NotFound, Validation } from '../../../../src/domain/errors';
import { fixtureBylawsText, makeBylawsRevision } from '../../../support/bylaws-dues';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeAdminMember, makeApprovedMember } from '../../../support/fixtures';

const approved = { role: 'approved', memberId: 'member-2' } as const;
const admin = { role: 'admin', memberId: 'member-3' } as const;
const now = new Date('2026-12-14T03:00:00.000Z');

function setup() {
  return createInMemoryDependencies({ members: [makeApprovedMember(2), makeAdminMember(3)], now });
}

describe('정관 보기', () => {
  it('판이 없으면 NotFound', async () => {
    await expect(createViewBylaws(setup()).execute(approved)).rejects.toBeInstanceOf(NotFound);
  });

  it('최신 판의 본문, 장·조 블록, 조항 수, 개정 내역 표기를 돌려준다', async () => {
    const deps = setup();
    await deps.bylaws.add(makeBylawsRevision(1, { text: '이전 판' }));
    await deps.bylaws.add(makeBylawsRevision(2, { text: fixtureBylawsText }));
    const result = await createViewBylaws(deps).execute(approved);
    expect(result).toMatchObject({
      version: 2,
      text: fixtureBylawsText,
      revisionNote: '2026.01.02 테스트 2판',
      revisedAt: makeBylawsRevision(2).revisedAt,
      articleCount: 3,
    });
    expect(result.blocks[0]).toEqual({ type: 'chapter', number: 1, title: '총칙' });
    expect(result.blocks[1]).toMatchObject({ type: 'article', heading: '제1조', title: '명칭' });
    expect(result).not.toHaveProperty('revisedBy');
  });

  it('개정 내역 표기가 없으면 속성이 없다', async () => {
    const deps = setup();
    await deps.bylaws.add(makeBylawsRevision(1, { revisionNote: undefined }));
    expect(await createViewBylaws(deps).execute(approved)).not.toHaveProperty('revisionNote');
  });
});

describe('정관 개정 이력', () => {
  it('최신 판부터 판 번호, 개정 내역 표기, 개정 시각만 돌려준다', async () => {
    const deps = setup();
    await deps.bylaws.add(makeBylawsRevision(1, { revisionNote: undefined }));
    await deps.bylaws.add(makeBylawsRevision(2));
    expect(await createListBylawsRevisions(deps).execute(approved)).toEqual([
      { version: 2, revisionNote: '2026.01.02 테스트 2판', revisedAt: makeBylawsRevision(2).revisedAt },
      { version: 1, revisedAt: makeBylawsRevision(1).revisedAt },
    ]);
  });
});

describe('정관 개정', () => {
  it('판이 없으면 1판을 만든다', async () => {
    const deps = setup();
    const result = await createReviseBylaws(deps).execute(admin, {
      text: fixtureBylawsText,
      revisionNote: '2026.12.14 제정',
      baseVersion: 0,
    });
    expect(result).toMatchObject({ version: 1, revisionNote: '2026.12.14 제정', revisedAt: now, articleCount: 3 });
    expect(await deps.bylaws.findLatest()).toEqual({
      version: 1,
      text: fixtureBylawsText,
      revisionNote: '2026.12.14 제정',
      revisedAt: now,
      revisedBy: 'member-3',
    });
  });

  it('다음 판을 추가하고 이전 판을 남긴다', async () => {
    const deps = setup();
    await deps.bylaws.add(makeBylawsRevision(1));
    await createReviseBylaws(deps).execute(admin, { text: '제1장 총칙\n제1조(명칭) 개정', baseVersion: 1 });
    const revisions = await deps.bylaws.listRevisions();
    expect(revisions.map((r) => r.version)).toEqual([2, 1]);
    expect(revisions[1]).toEqual(makeBylawsRevision(1));
    expect(revisions[0]).not.toHaveProperty('revisionNote');
  });

  it('본 판이 최신 판이 아니면 Conflict이고 저장하지 않는다', async () => {
    const deps = setup();
    await deps.bylaws.add(makeBylawsRevision(1));
    await deps.bylaws.add(makeBylawsRevision(2));
    await expect(
      createReviseBylaws(deps).execute(admin, { text: '늦게 저장한 본문', baseVersion: 1 }),
    ).rejects.toBeInstanceOf(Conflict);
    expect((await deps.bylaws.listRevisions()).map((r) => r.version)).toEqual([2, 1]);
  });

  it('두 관리자가 같은 판에서 동시에 개정하면 한쪽만 성공한다', async () => {
    const deps = setup();
    await deps.bylaws.add(makeBylawsRevision(1));
    const revise = createReviseBylaws(deps);
    const results = await Promise.allSettled([
      revise.execute(admin, { text: '관리자 A의 본문', baseVersion: 1 }),
      revise.execute({ role: 'admin', memberId: 'member-2' }, { text: '관리자 B의 본문', baseVersion: 1 }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(Conflict);
    expect((await deps.bylaws.listRevisions()).map((r) => r.version)).toEqual([2, 1]);
  });

  it('본문이 공백뿐이면 Validation', async () => {
    const deps = setup();
    await expect(createReviseBylaws(deps).execute(admin, { text: ' \n ', baseVersion: 0 })).rejects.toBeInstanceOf(
      Validation,
    );
    expect(await deps.bylaws.listRevisions()).toEqual([]);
  });
});
