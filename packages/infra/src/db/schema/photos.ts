import { date, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { members } from './members';

// 사진 파일은 비공개 버킷에 두고 저장소 경로만 저장한다. 올린 회원 참조는 회원 삭제 시 NULL이 된다.
export const activityPhotos = pgTable('activity_photos', {
  id: text('id').primaryKey(),
  path: text('path').notNull().unique('activity_photos_path_unique'),
  thumbnailPath: text('thumbnail_path'),
  eventName: text('event_name').notNull(),
  date: date('date', { mode: 'string' }).notNull(),
  caption: text('caption'),
  authorId: text('author_id').references(() => members.id, { onDelete: 'set null', onUpdate: 'cascade' }),
  hiddenAt: timestamp('hidden_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}).enableRLS();
