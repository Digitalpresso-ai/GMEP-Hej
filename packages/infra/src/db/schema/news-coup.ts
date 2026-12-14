import type { CoupCategory, CoupKind, CoupRecruitStatus, NewsKind } from '@gmep-hej/core';
import { sql } from 'drizzle-orm';
import { check, date, integer, pgEnum, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';
import { members } from './members';

export const newsKind = pgEnum('news_kind', ['press', 'investment']);
export const coupKind = pgEnum('coup_kind', ['opportunity', 'achievement']);
export const coupCategory = pgEnum('coup_category', [
  'government_support',
  'rnd',
  'consortium',
  'exhibition',
  'poc',
  'global_expansion',
  'joint_ir',
  'talent',
  'other',
]);
export const coupRecruitStatus = pgEnum('coup_recruit_status', ['open', 'formed', 'closed']);

// core의 값 목록과 enum 값이 어긋나면 타입 검사가 실패한다.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;
const sameEnums: [
  Same<NewsKind, (typeof newsKind.enumValues)[number]>,
  Same<CoupKind, (typeof coupKind.enumValues)[number]>,
  Same<CoupCategory, (typeof coupCategory.enumValues)[number]>,
  Same<CoupRecruitStatus, (typeof coupRecruitStatus.enumValues)[number]>,
] = [true, true, true, true];
void sameEnums;

// 게시물의 작성자 참조는 회원 삭제 시 NULL이 된다(탈퇴한 회원의 게시물은 남긴다).
export const newsPosts = pgTable('news_posts', {
  id: text('id').primaryKey(),
  kind: newsKind('kind').notNull(),
  title: text('title').notNull(),
  source: text('source').notNull(),
  date: date('date', { mode: 'string' }).notNull(),
  amount: text('amount'),
  relatedMembers: text('related_members'),
  url: text('url'),
  summary: text('summary'),
  authorId: text('author_id').references(() => members.id, { onDelete: 'set null', onUpdate: 'cascade' }),
  hiddenAt: timestamp('hidden_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}).enableRLS();

// 기회와 성과를 한 테이블에 두고, 구분별 필수 열을 check 제약으로 확인한다.
export const coupPosts = pgTable(
  'coup_posts',
  {
    id: text('id').primaryKey(),
    kind: coupKind('kind').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    url: text('url'),
    // 기회
    category: coupCategory('category'),
    recruitStatus: coupRecruitStatus('recruit_status'),
    partnerWanted: text('partner_wanted'),
    program: text('program'),
    deadline: date('deadline', { mode: 'string' }),
    ourRole: text('our_role'),
    budget: text('budget'),
    // 성과
    result: text('result'),
    achievedOn: date('achieved_on', { mode: 'string' }),
    externalPartners: text('external_partners'),
    photoPath: text('photo_path'),
    authorId: text('author_id').references(() => members.id, { onDelete: 'set null', onUpdate: 'cascade' }),
    hiddenAt: timestamp('hidden_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    check(
      'coup_posts_kind_fields',
      sql`(${table.kind} = 'opportunity' and ${table.category} is not null and ${table.recruitStatus} is not null and ${table.partnerWanted} is not null)
        or (${table.kind} = 'achievement' and ${table.result} is not null and ${table.achievedOn} is not null)`,
    ),
  ],
).enableRLS();

// 성과의 함께한 동문. Co-up이나 회원이 삭제되면 연결도 삭제한다.
export const coupPartners = pgTable(
  'coup_partners',
  {
    coupId: text('coup_id')
      .notNull()
      .references(() => coupPosts.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    memberId: text('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** 저장한 순서. 0부터 */
    position: integer('position').notNull(),
  },
  (table) => [primaryKey({ name: 'coup_partners_pk', columns: [table.coupId, table.memberId] })],
).enableRLS();

// 관심 표시. Co-up이나 회원이 삭제되면 함께 삭제한다.
export const coupInterests = pgTable(
  'coup_interests',
  {
    coupId: text('coup_id')
      .notNull()
      .references(() => coupPosts.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    memberId: text('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (table) => [primaryKey({ name: 'coup_interests_pk', columns: [table.coupId, table.memberId] })],
).enableRLS();
