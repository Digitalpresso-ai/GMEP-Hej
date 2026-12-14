import { PHOTO_MAX_BYTES } from '@gmep-hej/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { shrinkPhoto, shrinkPhotoFile } from '../../src/lib/shrink-photo';

// jsdom에는 createImageBitmap과 캔버스 그리기가 없어서 대체한다. toBlob은 요청한 형식과 정한 크기의 Blob을 돌려준다.
let bitmap = { width: 4000, height: 3000 };
let encodedSize = 1000;
const sizes: { width: number; height: number; type?: string; quality?: unknown }[] = [];

beforeEach(() => {
  bitmap = { width: 4000, height: 3000 };
  encodedSize = 1000;
  sizes.length = 0;
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ ...bitmap, close: vi.fn() })));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (this: HTMLCanvasElement, callback, type, quality) {
    sizes.push({ width: this.width, height: this.height, type, quality });
    callback(new Blob([new Uint8Array(encodedSize)], { type: type ?? 'image/png' }));
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const file = (name: string, type: string, size = 10) => new File([new Uint8Array(size)], name, { type });

describe('shrinkPhoto', () => {
  it('긴 변이 2000px를 넘으면 2000px JPEG(품질 0.86)로 줄이고, 요청하면 작은 사진도 만든다', async () => {
    const result = await shrinkPhoto(file('big.png', 'image/png'), { thumbnailLongEdge: 480 });
    expect(sizes).toEqual([
      { width: 2000, height: 1500, type: 'image/jpeg', quality: 0.86 },
      { width: 480, height: 360, type: 'image/jpeg', quality: 0.86 },
    ]);
    expect(result).toMatchObject({ ok: true, photo: { type: 'image/jpeg' }, thumbnail: { type: 'image/jpeg' } });
  });

  it('작은 사진을 요청하지 않으면 만들지 않는다', async () => {
    const result = await shrinkPhoto(file('big.png', 'image/png'));
    expect(sizes).toHaveLength(1);
    expect(result).toMatchObject({ ok: true, thumbnail: null });
  });

  it('긴 변 기준을 바꿀 수 있다', async () => {
    await shrinkPhoto(file('big.png', 'image/png'), { longEdge: 800 });
    expect(sizes).toEqual([{ width: 800, height: 600, type: 'image/jpeg', quality: 0.86 }]);
  });

  it('작고 2.5MB 미만인 사진은 원본 파일을 그대로 쓴다', async () => {
    bitmap = { width: 1200, height: 900 };
    const small = file('small.webp', 'image/webp', 100);
    const result = await shrinkPhoto(small, { thumbnailLongEdge: 480 });
    expect(result.ok && result.photo).toBe(small);
    expect(sizes).toHaveLength(1);
  });

  it('줄일 필요가 없어도 2.5MB 이상이면 JPEG로 다시 저장한다', async () => {
    bitmap = { width: 1200, height: 900 };
    const result = await shrinkPhoto(file('heavy.png', 'image/png', 3e6));
    expect(sizes).toEqual([{ width: 1200, height: 900, type: 'image/jpeg', quality: 0.86 }]);
    expect(result).toMatchObject({ ok: true, photo: { type: 'image/jpeg' } });
  });

  it('줄인 뒤에도 5MB를 넘으면 올릴 수 없다', async () => {
    encodedSize = PHOTO_MAX_BYTES + 1;
    expect(await shrinkPhoto(file('huge.jpg', 'image/jpeg', 3e6))).toEqual({ ok: false });
  });

  it('이미지를 읽지 못하면 원본을 그대로 검사하고 작은 사진 없이 올린다', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn(async () => Promise.reject(new Error('decode'))));
    const result = await shrinkPhoto(file('a.jpg', 'image/jpeg'), { thumbnailLongEdge: 480 });
    expect(result).toMatchObject({ ok: true, thumbnail: null });
  });

  it('이미지를 읽지 못하고 원본이 5MB를 넘으면 올릴 수 없다', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn(async () => Promise.reject(new Error('decode'))));
    expect(await shrinkPhoto(file('a.jpg', 'image/jpeg', PHOTO_MAX_BYTES + 1))).toEqual({ ok: false });
  });

  it('허용하지 않는 형식은 줄이지 않고 올릴 수 없다', async () => {
    expect(await shrinkPhoto(file('a.gif', 'image/gif'))).toEqual({ ok: false });
    expect(sizes).toEqual([]);
  });
});

describe('shrinkPhotoFile', () => {
  it('줄인 사진을 원래 이름의 JPEG File로 돌려준다', async () => {
    const result = await shrinkPhotoFile(file('me.png', 'image/png'), 800);
    expect(result).toBeInstanceOf(File);
    expect(result).toMatchObject({ name: 'me.png', type: 'image/jpeg', size: 1000 });
    expect(sizes[0]).toMatchObject({ width: 800, height: 600 });
  });

  it('원본을 그대로 쓰면 같은 File을 돌려준다', async () => {
    bitmap = { width: 600, height: 400 };
    const small = file('me.jpg', 'image/jpeg');
    expect(await shrinkPhotoFile(small, 800)).toBe(small);
  });

  it('규칙에 맞지 않으면 null', async () => {
    expect(await shrinkPhotoFile(file('me.gif', 'image/gif'))).toBeNull();
  });
});
