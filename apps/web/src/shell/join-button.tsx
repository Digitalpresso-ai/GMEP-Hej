import { ButtonLink } from '../components/button';
import { useSession } from '../session/session';
import { joinActionOf } from './menu';

/**
 * 역할·상태에 따라 문구가 바뀌는 가입 상태 버튼(시안 #homeJoin, #addMember).
 * 모두 /join으로 이동한다. 가입·신청서 수정·내 정보 수정은 /join 화면이 역할에 따라 나눈다.
 */
export function JoinButton({ onInk = false }: { onInk?: boolean }) {
  const { me } = useSession();
  const action = joinActionOf(me);
  return (
    <ButtonLink to="/join" variant={action.primary ? 'primary' : 'outline'} onInk={onInk}>
      {action.label}
    </ButtonLink>
  );
}
