import { cx } from './cx';

/** 시안에서 쓰는 지름(px)과 글자 크기 짝. 56이 기본(.av). */
const sizes = {
  32: 'size-8 text-[13px]',
  34: 'size-[34px] text-[14px]',
  40: 'size-10 text-[16px]',
  44: 'size-11 text-[17px]',
  56: 'size-14 text-[20px]',
  76: 'size-[76px] text-[28px]',
} as const;

export type AvatarSize = keyof typeof sizes;

export type AvatarProps = {
  name: string | undefined;
  /** https:// 주소만 표시한다. 그 밖의 값은 이름 첫 글자로 대신한다. */
  photoUrl?: string | null;
  size?: AvatarSize;
  className?: string;
};

export function initialOf(name: string | undefined): string {
  return (name ?? '').trim().charAt(0) || '?';
}

function safePhoto(url: string | null | undefined): string | undefined {
  return url && /^https:\/\//i.test(url) ? url : undefined;
}

/** 시안 .av: 사진이 있으면 사진, 없으면 이름 첫 글자. 이름은 옆에 따로 적으므로 사진의 대체 글은 비운다. */
export function Avatar({ name, photoUrl, size = 56, className }: AvatarProps) {
  const src = safePhoto(photoUrl);
  return (
    <span
      className={cx(
        'grid flex-none place-items-center overflow-hidden rounded-full bg-brick font-extrabold text-brick-ink',
        sizes[size],
        className,
      )}
    >
      {src ? <img src={src} alt="" className="size-full object-cover" /> : initialOf(name)}
    </span>
  );
}
