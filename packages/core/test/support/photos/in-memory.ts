import { Conflict } from '../../../src/domain/errors';
import { compareActivityPhotos, type ActivityPhoto } from '../../../src/domain/photos/activity-photo';
import type { ActivityPhotoRepository } from '../../../src/domain/photos/activity-photo-repository';
import { applyLimit, type ListPostsOptions, type PostVisibility } from '../../../src/domain/post';
import { withoutUndefined } from '../without-undefined';

function clonePhoto(photo: ActivityPhoto): ActivityPhoto {
  return {
    ...withoutUndefined(photo),
    createdAt: new Date(photo.createdAt),
    hiddenAt: photo.hiddenAt === null ? null : new Date(photo.hiddenAt),
  };
}

const visible = (options: PostVisibility) => (photo: ActivityPhoto) => options.includeHidden || photo.hiddenAt === null;

export class InMemoryActivityPhotoRepository implements ActivityPhotoRepository {
  private readonly rows = new Map<string, ActivityPhoto>();

  constructor(initial: readonly ActivityPhoto[] = []) {
    for (const photo of initial) this.rows.set(photo.id, clonePhoto(photo));
  }

  /** 테스트에서 저장된 값을 확인할 때 쓴다. 숨김 포함, compareActivityPhotos 순서 */
  all(): ActivityPhoto[] {
    return [...this.rows.values()].sort(compareActivityPhotos).map(clonePhoto);
  }

  async list(options: ListPostsOptions): Promise<ActivityPhoto[]> {
    const rows = [...this.rows.values()].filter(visible(options)).sort(compareActivityPhotos);
    return applyLimit(rows, options.limit).map(clonePhoto);
  }

  async findById(id: string, visibility: PostVisibility): Promise<ActivityPhoto | null> {
    const photo = this.rows.get(id);
    return photo && visible(visibility)(photo) ? clonePhoto(photo) : null;
  }

  async save(photo: ActivityPhoto): Promise<void> {
    const samePath = [...this.rows.values()].find((row) => row.path === photo.path && row.id !== photo.id);
    if (samePath) throw new Conflict('이미 등록된 사진입니다.');
    this.rows.set(photo.id, clonePhoto(photo));
  }

  async delete(id: string): Promise<void> {
    this.rows.delete(id);
  }

  /** 회원 삭제: 사진은 남기고 올린 회원만 비운다(activity_photos.author_id ON DELETE SET NULL). */
  detachMember(memberId: string): void {
    for (const photo of this.rows.values()) if (photo.authorId === memberId) photo.authorId = null;
  }
}

export interface InMemoryPhotoRepositories {
  readonly photos: InMemoryActivityPhotoRepository;
}

/** 빈 저장소를 만들고 DB의 삭제 규칙과 같게 회원 삭제에 연결한다. */
export function createInMemoryPhotoRepositories(members: {
  onDelete(listener: (memberId: string) => void): void;
}): InMemoryPhotoRepositories {
  const photos = new InMemoryActivityPhotoRepository();
  members.onDelete((memberId) => photos.detachMember(memberId));
  return { photos };
}
