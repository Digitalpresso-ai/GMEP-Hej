import type { ListPostsOptions, PostVisibility } from '../post';
import type { ActivityPhoto } from './activity-photo';

/** 구현이 지킬 동작은 test/support의 defineActivityPhotoRepositoryContract가 기준이다. */
export interface ActivityPhotoRepository {
  /** compareActivityPhotos 순서. 앨범은 groupPhotosIntoAlbums로 묶는다. */
  list(options: ListPostsOptions): Promise<ActivityPhoto[]>;
  /** includeHidden이 false면 숨김 사진은 null이다. */
  findById(id: string, visibility: PostVisibility): Promise<ActivityPhoto | null>;
  /**
   * 같은 id가 있으면 덮어쓴다. 다른 사진이 이미 쓰는 path로 저장하면 Conflict.
   * authorId는 있는 회원이어야 한다.
   */
  save(photo: ActivityPhoto): Promise<void>;
  /** 대상이 없어도 성공한다. 저장소 파일 삭제는 유스케이스가 FileStorage로 한다. */
  delete(id: string): Promise<void>;
}
