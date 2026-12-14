import { PHOTO_MAX_BYTES } from '@gmep-hej/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { preparePhoto } from '../../src/views/photos/prepare-photo';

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

describe('preparePhoto', () => {
  it('긴 변이 2000px를 넘으면 2000px JPEG(품질 0.86)로 줄이고 480px 작은 사진을 만든다', async () => {
    const result = await preparePhoto(file('big.png', 'image/png'));
    expect(sizes).toEqual([
      { width: 2000, height: 1500, type: 'image/jpeg', quality: 0.86 },
      { width: 480, height: 360, type: 'image/jpeg', quality: 0.86 },
    ]);
    expect(result).toMatchObject({ ok: true, photo: { original: { type: 'image/jpeg' }, thumbnail: { type: 'image/jpeg' } } });
  });

  it('작고 2.5MB 미만인 사진은 원본 파일을 그대로 쓴다', async () => {
    bitmap = { width: 1200, height: 900 };
    const small = file('small.webp', 'image/webp', 100);
    const result = await preparePhoto(small);
    expect(result.ok && result.photo.original).toBe(small);
    expect(sizes).toHaveLength(1);
  });

  it('줄인 뒤에도 5MB를 넘으면 올릴 수 없다', async () => {
    encodedSize = PHOTO_MAX_BYTES + 1;
    expect(await preparePhoto(file('huge.jpg', 'image/jpeg', 3e6))).toEqual({ ok: false });
  });

  it('이미지를 읽지 못하면 원본을 그대로 검사하고 작은 사진 없이 올린다', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn(async () => Promise.reject(new Error('decode'))));
    const result = await preparePhoto(file('a.jpg', 'image/jpeg'));
    expect(result).toMatchObject({ ok: true, photo: { thumbnail: null } });
  });

  it('허용하지 않는 형식은 줄이지 않고 올릴 수 없다', async () => {
    expect(await preparePhoto(file('a.gif', 'image/gif'))).toEqual({ ok: false });
    expect(sizes).toEqual([]);
  });
});
