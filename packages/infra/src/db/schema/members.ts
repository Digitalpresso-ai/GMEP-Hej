import type { MemberStatus } from '@gmep-hej/core';
import { boolean, pgEnum, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { cohorts } from './cohorts';

export const memberStatus = pgEnum('member_status', ['pending', 'approved', 'rejected']);

// core의 MemberStatus와 enum 값이 어긋나면 타입 검사가 실패한다.
type DbMemberStatus = (typeof memberStatus.enumValues)[number];
const sameStatuses: [MemberStatus, DbMemberStatus] extends [DbMemberStatus, MemberStatus] ? true : never = true;
void sameStatuses;

export const members = pgTable('members', {
  // 인증 계정 ID 문자열. auth 스키마를 참조하는 외래키는 두지 않는다(PGlite에 없고, 행 삭제는 유스케이스가 한다).
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  // restrict: 회원이 있는 기수는 삭제할 수 없다.
  cohortId: text('cohort_id')
    .notNull()
    .references(() => cohorts.id, { onDelete: 'restrict', onUpdate: 'restrict' }),
  email: text('email').notNull().unique('members_email_unique'),
  company: text('company'),
  title: text('title'),
  field: text('field'),
  city: text('city'),
  phone: text('phone'),
  link: text('link'),
  bio: text('bio'),
  promo: text('promo'),
  offer: text('offer'),
  photoPath: text('photo_path'),
  status: memberStatus('status').notNull(),
  isAdmin: boolean('is_admin').notNull().default(false),
  consentAt: timestamp('consent_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  // 승인한 관리자의 회원 ID. 그 관리자가 탈퇴해도 기록을 남기도록 외래키를 두지 않는다.
  approvedBy: text('approved_by'),
}).enableRLS();
