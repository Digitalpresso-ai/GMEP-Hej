import { sql } from 'drizzle-orm';
import { check, integer, pgTable, text, timestamp, unique } from 'drizzle-orm/pg-core';
import { members } from './members';

// 정관은 개정할 때마다 판을 추가한다. version이 가장 큰 판이 최신 판이다.
export const bylawsRevisions = pgTable(
  'bylaws_revisions',
  {
    version: integer('version').primaryKey(),
    text: text('text').notNull(),
    revisionNote: text('revision_note'),
    revisedAt: timestamp('revised_at', { withTimezone: true }).notNull(),
    revisedBy: text('revised_by').references(() => members.id, { onDelete: 'set null', onUpdate: 'cascade' }),
  },
  (table) => [check('bylaws_revisions_version_positive', sql`${table.version} > 0`)],
).enableRLS();

/** 회비 안내 설정은 한 행뿐이다. id는 이 값으로 고정한다. */
export const duesSettingsRowId = 'current';

export const duesSettings = pgTable(
  'dues_settings',
  {
    id: text('id').primaryKey(),
    monthlyAmountWon: integer('monthly_amount_won').notNull(),
    dueDescription: text('due_description'),
    bankName: text('bank_name'),
    accountHolder: text('account_holder'),
    accountNumber: text('account_number'),
    depositorNameRule: text('depositor_name_rule'),
    notice: text('notice'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
    updatedBy: text('updated_by').references(() => members.id, { onDelete: 'set null', onUpdate: 'cascade' }),
  },
  (table) => [
    check('dues_settings_single_row', sql`${table.id} = 'current'`),
    check('dues_settings_amount_non_negative', sql`${table.monthlyAmountWon} >= 0`),
  ],
).enableRLS();

// 회원이 삭제되면 member_id만 NULL이 되고 월·납부 사실은 결산 집계를 위해 남는다.
// NULL은 unique 비교에서 서로 다른 값이므로 탈퇴한 회원의 기록이 여러 개 남아도 된다.
export const duesPayments = pgTable(
  'dues_payments',
  {
    id: text('id').primaryKey(),
    month: text('month').notNull(),
    memberId: text('member_id').references(() => members.id, { onDelete: 'set null', onUpdate: 'cascade' }),
    paidAt: timestamp('paid_at', { withTimezone: true }).notNull(),
    markedBy: text('marked_by').references(() => members.id, { onDelete: 'set null', onUpdate: 'cascade' }),
  },
  (table) => [
    unique('dues_payments_month_member_unique').on(table.month, table.memberId),
    check('dues_payments_month_format', sql`${table.month} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
  ],
).enableRLS();
