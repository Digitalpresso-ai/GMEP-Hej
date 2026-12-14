import {
  PHOTO_CONTENT_TYPES,
  PHOTO_JPEG_QUALITY,
  PHOTO_LONG_EDGE,
  PHOTO_MAX_BYTES,
  PHOTO_THUMBNAIL_LONG_EDGE,
  type ActivityPhotoContentType,
} from '@gmep-hej/contracts';
import type { PreparedPhoto } from '../../api/photos';

// 올리기 전에 브라우저에서 사진을 줄인다(시안의 shrink 규칙).
// 원본: 긴 변 2000px로 줄이고 JPEG 품질 0.86으로 바꾼다. 줄일 필요가 없고 2.5MB 미만이면 원본 파일을 그대로 쓴다.
// 작은 사진: 긴 변 480px JPEG. 만들지 못하면 작은 사진 없이 올린다.

/** 시안 shrink가 원본을 그대로 쓰는 크기 기준 */
const KEEP_ORIGINAL_BELOW_BYTES = 2.5e6;

export function isPhotoContentType(type: string): type is ActivityPhotoContentType {
  return (PHOTO_CONTENT_TYPES as readonly string[]).includes(type);
}

type TypedBlob = Blob & { type: ActivityPhotoContentType };

function asTyped(blob: Blob): TypedBlob | null {
  return isPhotoContentType(blob.type) ? (blob as TypedBlob) : null;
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

export type PrepareResult = { ok: true; photo: PreparedPhoto } | { ok: false };

/**
 * 줄인 원본과 작은 사진을 만든다. 줄인 뒤에도 5MB를 넘거나 허용 형식이 아니면 ok: false다.
 * 이미지를 읽지 못하면 원본 파일을 그대로 검사한다(시안 shrink와 같다).
 */
export async function preparePhoto(file: File): Promise<PrepareResult> {
  let original: Blob = file;
  let thumbnail: Blob | null = null;
  if (isPhotoContentType(file.type)) {
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(file);
      const needsResize = Math.max(bitmap.width, bitmap.height) > PHOTO_LONG_EDGE;
      if (needsResize || file.size >= KEEP_ORIGINAL_BELOW_BYTES) original = (await drawJpeg(bitmap, PHOTO_LONG_EDGE)) ?? file;
      thumbnail = await drawJpeg(bitmap, PHOTO_THUMBNAIL_LONG_EDGE);
    } catch {
      original = file;
      thumbnail = null;
    } finally {
      bitmap?.close();
    }
  }
  const typed = asTyped(original);
  if (typed === null || typed.size > PHOTO_MAX_BYTES) return { ok: false };
  const typedThumbnail = thumbnail === null ? null : asTyped(thumbnail);
  return { ok: true, photo: { original: typed, thumbnail: typedThumbnail } };
}
