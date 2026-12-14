import { PHOTO_CONTENT_TYPES, PHOTO_JPEG_QUALITY, PHOTO_LONG_EDGE, PHOTO_MAX_BYTES } from '@gmep-hej/contracts';

// 올리기 전에 브라우저에서 사진을 줄인다(시안의 shrink 규칙).
// 긴 변을 longEdge(기본 2000px)로 줄이고 JPEG 품질 0.86으로 바꾼다. 줄일 필요가 없고 2.5MB 미만이면 원본 파일을 그대로 쓴다.
// 이미지를 읽지 못하면 원본 파일을 그대로 검사한다. 줄인 뒤에도 5MB를 넘거나 허용 형식이 아니면 올릴 수 없다.

/** 시안 shrink가 원본을 그대로 쓰는 크기 기준 */
const KEEP_ORIGINAL_BELOW_BYTES = 2.5e6;

export type UploadPhotoType = (typeof PHOTO_CONTENT_TYPES)[number];
export type UploadPhotoBlob = Blob & { type: UploadPhotoType };

export function isUploadPhotoType(type: string): type is UploadPhotoType {
  return (PHOTO_CONTENT_TYPES as readonly string[]).includes(type);
}

function asTyped(blob: Blob): UploadPhotoBlob | null {
  return isUploadPhotoType(blob.type) ? (blob as UploadPhotoBlob) : null;
}

async function drawJpeg(bitmap: ImageBitmap, longEdge: number): Promise<Blob | null> {
  const scale = Math.min(1, longEdge / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', PHOTO_JPEG_QUALITY));
}

export type ShrinkPhotoOptions = {
  /** 줄인 사진의 긴 변(px). 기본 2000 */
  longEdge?: number;
  /** 주면 이 긴 변의 작은 사진도 만든다. 만들지 못하면 thumbnail은 null */
  thumbnailLongEdge?: number;
};

export type ShrinkPhotoResult = { ok: true; photo: UploadPhotoBlob; thumbnail: UploadPhotoBlob | null } | { ok: false };

export async function shrinkPhoto(file: File, options: ShrinkPhotoOptions = {}): Promise<ShrinkPhotoResult> {
  const longEdge = options.longEdge ?? PHOTO_LONG_EDGE;
  let photo: Blob = file;
  let thumbnail: Blob | null = null;
  if (isUploadPhotoType(file.type)) {
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(file);
      const needsResize = Math.max(bitmap.width, bitmap.height) > longEdge;
      if (needsResize || file.size >= KEEP_ORIGINAL_BELOW_BYTES) photo = (await drawJpeg(bitmap, longEdge)) ?? file;
      if (options.thumbnailLongEdge !== undefined) thumbnail = await drawJpeg(bitmap, options.thumbnailLongEdge);
    } catch {
      photo = file;
      thumbnail = null;
    } finally {
      bitmap?.close();
    }
  }
  const typed = asTyped(photo);
  if (typed === null || typed.size > PHOTO_MAX_BYTES) return { ok: false };
  return { ok: true, photo: typed, thumbnail: thumbnail === null ? null : asTyped(thumbnail) };
}

/**
 * 한 장만 올리는 화면(프로필 사진, Co-up 성과 사진)용. 줄인 사진을 원래 파일 이름의 File로 돌려준다.
 * 규칙에 맞지 않으면 null이다. 원본을 그대로 쓰면 같은 File 객체를 돌려준다.
 */
export async function shrinkPhotoFile(file: File, longEdge?: number): Promise<File | null> {
  const result = await shrinkPhoto(file, longEdge === undefined ? {} : { longEdge });
  if (!result.ok) return null;
  if (result.photo === file) return file;
  return new File([result.photo], file.name, { type: result.photo.type });
}
