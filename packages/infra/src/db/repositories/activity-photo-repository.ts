import {
  Conflict,
  type ActivityPhoto,
  type ActivityPhotoRepository,
  type ListPostsOptions,
  type PostVisibility,
} from '@gmep-hej/core';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { Database } from '../database';
import { findPgError, pgErrorCodes, runIsolated } from '../pg-error';
import { activityPhotos } from '../schema';
import { visibleOnly } from './post-query';

type PhotoRow = typeof activityPhotos.$inferSelect;

const pathUniqueConstraint = 'activity_photos_path_unique';

export class DrizzleActivityPhotoRepository implements ActivityPhotoRepository {
  constructor(private readonly db: Database) {}

  async list(options: ListPostsOptions): Promise<ActivityPhoto[]> {
    // compareActivityPhotos와 같은 순서
    const query = this.db
      .select()
      .from(activityPhotos)
      .where(visibleOnly(activityPhotos.hiddenAt, options))
      .orderBy(desc(activityPhotos.createdAt), sql`${activityPhotos.id} collate "C"`)
      .$dynamic();
    const rows = options.limit === undefined ? await query : await query.limit(options.limit);
    return rows.map(toPhoto);
  }

  async findById(id: string, visibility: PostVisibility): Promise<ActivityPhoto | null> {
    const [row] = await this.db
      .select()
      .from(activityPhotos)
      .where(and(eq(activityPhotos.id, id), visibleOnly(activityPhotos.hiddenAt, visibility)));
    return row ? toPhoto(row) : null;
  }

  async save(photo: ActivityPhoto): Promise<void> {
    const { id, ...changes } = {
      id: photo.id,
      path: photo.path,
      thumbnailPath: photo.thumbnailPath,
      eventName: photo.eventName,
      date: photo.date,
      caption: photo.caption ?? null,
      authorId: photo.authorId,
      hiddenAt: photo.hiddenAt,
      createdAt: photo.createdAt,
    };
    try {
      await runIsolated(this.db, (db) =>
        db.insert(activityPhotos).values({ id, ...changes }).onConflictDoUpdate({ target: activityPhotos.id, set: changes }),
      );
    } catch (error) {
      const pgError = findPgError(error);
      if (pgError?.code === pgErrorCodes.uniqueViolation && pgError.constraint === pathUniqueConstraint) {
        throw new Conflict('이미 등록된 사진입니다.');
      }
      throw error;
    }
  }

  async delete(id: string): Promise<void> {
    await this.db.delete(activityPhotos).where(eq(activityPhotos.id, id));
  }
}

function toPhoto(row: PhotoRow): ActivityPhoto {
  const photo: ActivityPhoto = {
    id: row.id,
    path: row.path,
    thumbnailPath: row.thumbnailPath,
    eventName: row.eventName,
    date: row.date,
    authorId: row.authorId,
    hiddenAt: row.hiddenAt,
    createdAt: row.createdAt,
  };
  if (row.caption !== null) photo.caption = row.caption;
  return photo;
}
