import type { MemberCard } from '@gmep-hej/contracts';
import { Link } from 'react-router';
import { initialOf } from '../../components/avatar';
import { cx } from '../../components/cx';
import { safeHttpsUrl } from '../news/news-labels';

// 시안 SLOTS: 얼굴 자리 20개의 [가로 %, 세로 %, 지름 %]
const slots: readonly (readonly [number, number, number])[] = [
  [50, 50, 22], [24, 30, 15], [76, 28, 16], [22, 72, 14], [78, 72, 15], [50, 14, 11], [50, 86, 12], [8, 50, 10],
  [92, 50, 10], [36, 64, 9], [64, 36, 9], [36, 8, 8], [64, 92, 8], [10, 16, 8], [90, 86, 8], [90, 12, 7],
  [10, 88, 7], [66, 62, 8], [34, 38, 8], [50, 30, 6],
];

// 시안 .faces .f0~.f3의 바탕색
const faceTones = ['bg-brick text-brick-ink', 'bg-mute text-bg', 'bg-press text-brick-ink', 'bg-line text-ink'] as const;

// 위치는 transform으로 잡으므로 bob 애니메이션은 margin-top을 움직인다(시안과 같다).
// motion-safe: 사용자가 동작 줄이기를 켜면 움직이지 않는다.
const faceBase =
  'absolute grid aspect-square -translate-x-1/2 -translate-y-1/2 place-items-center overflow-hidden rounded-full p-0 font-extrabold motion-safe:animate-bob';

/** 시안: 자리마다 0.7초씩 어긋나게 시작한다(6초 주기 안에서). */
function bobDelay(index: number): string {
  return `${-(((index * 7) % 60) / 10)}s`;
}

function slotStyle(index: number) {
  const [x, y, w] = slots[index]!;
  return { left: `${x}%`, top: `${y}%`, width: `${w}%`, fontSize: `calc(${w}vw * 0.32)`, animationDelay: bobDelay(index) };
}

export type HomeFacesProps = {
  /** 최근에 승인된 순(최대 20명) */
  members: readonly MemberCard[];
  /** 승인 동문 전체 수 */
  total: number;
  onOpen: (member: MemberCard) => void;
};

/** 시안 #faces: 승인 동문 얼굴을 자리 20개에 놓는다. 20명을 넘으면 19명과 "+남은 수"를 놓는다. */
export function HomeFaces({ members, total, onOpen }: HomeFacesProps) {
  const capacity = slots.length;
  // 시안은 먼저 승인된 순으로 놓고 넘치면 최근 19명을 남긴다.
  const ordered = [...members].reverse();
  const shown = total > capacity ? ordered.slice(-(capacity - 1)) : ordered.slice(0, capacity);
  const more = total > capacity ? total - shown.length : 0;
  const used = shown.length + (more > 0 ? 1 : 0);
  const placeholders = Math.min(capacity - used, Math.max(0, 8 - shown.length));

  return (
    <div className="relative h-[clamp(300px,38vw,440px)]">
      {shown.map((member, index) => {
        const photo = safeHttpsUrl(member.photoUrl);
        return (
          <button
            key={member.id}
            type="button"
            aria-haspopup="dialog"
            aria-label={`${member.name} 프로필`}
            title={member.name}
            onClick={() => onOpen(member)}
            className={cx(
              faceBase,
              'border-[3px] border-ink shadow-[0_8px_24px_rgb(0_0_0/0.35)] transition-transform hover:z-[2] hover:scale-[1.12] hover:[animation-play-state:paused]',
              faceTones[index % faceTones.length],
            )}
            style={slotStyle(index)}
          >
            {photo ? <img src={photo} alt="" className="size-full object-cover" /> : initialOf(member.name)}
          </button>
        );
      })}
      {more > 0 ? (
        <Link
          to="/members"
          className={cx(faceBase, 'border-[3px] border-ink bg-bg text-[15px] text-ink no-underline')}
          style={{ ...slotStyle(shown.length), fontSize: undefined }}
        >
          +{more}
        </Link>
      ) : null}
      {Array.from({ length: placeholders }, (_, index) => (
        <span
          key={`empty-${index}`}
          aria-hidden="true"
          className={cx(faceBase, 'border-2 border-dashed', index === 0 ? 'border-brick' : 'border-mute opacity-50')}
          style={slotStyle(used + index)}
        />
      ))}
    </div>
  );
}
