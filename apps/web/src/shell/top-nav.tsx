import { Link, NavLink, useNavigate } from 'react-router';
import { logout } from '../api/auth';
import { Container } from '../components/layout';
import { CountBadge } from '../components/tag';
import { useToast } from '../components/toast';
import { useSession } from '../session/session';
import { MENU } from './menu';

// 시안 .tabs a. 기본은 640px 이하(모바일) 값이고 min-[641px]: 가 데스크톱 값이다.
const tabClass =
  'flex min-h-10 flex-none items-center rounded-md bg-nav-tint px-3 text-[14px] font-semibold no-underline opacity-75 min-[641px]:min-h-11 min-[641px]:bg-transparent min-[641px]:px-3.5 min-[641px]:text-[15px]';
const currentClass = 'aria-[current=page]:bg-brick aria-[current=page]:text-brick-ink aria-[current=page]:opacity-100';

export type TopNavProps = {
  /** 관리 메뉴 옆 승인 대기 수(시안 #pendBadge) */
  pendingCount?: number;
};

/** 시안 nav.top: 이름 표시와 메뉴. 640px 이하에서는 고정하지 않고 메뉴를 줄바꿈한다. */
export function TopNav({ pendingCount = 0 }: TopNavProps) {
  const { me, refresh } = useSession();
  const navigate = useNavigate();
  const toast = useToast();

  async function onLogout() {
    try {
      await logout();
      await refresh();
      navigate('/');
      toast('로그아웃했습니다');
    } catch (error) {
      toast(error instanceof Error ? error.message : '로그아웃하지 못했습니다');
    }
  }

  return (
    <nav aria-label="주 메뉴" className="static top-0 z-20 bg-ink text-bg min-[641px]:sticky">
      <Container className="flex flex-wrap items-center gap-2 pt-2.5 min-[641px]:min-h-[60px] min-[641px]:flex-nowrap min-[641px]:pt-0">
        <Link
          to="/"
          className="flex-1 text-[18px] font-extrabold whitespace-nowrap no-underline min-[641px]:mr-auto min-[641px]:flex-none"
        >
          GMEP <b className="text-brick">Hej</b> 동문회
        </Link>
        <div className="order-3 flex w-full flex-wrap gap-1 pb-2 min-[641px]:order-2 min-[641px]:w-auto min-[641px]:flex-nowrap min-[641px]:gap-0.5 min-[641px]:overflow-x-auto min-[641px]:pb-0 min-[641px]:[scrollbar-width:none]">
          {MENU.filter((item) => item.visible(me)).map((item) => (
            <NavLink key={item.to} to={item.to} end={item.to === '/'} className={`${tabClass} ${currentClass}`}>
              {item.label}
              {item.to === '/admin' ? <CountBadge count={pendingCount} label={`승인 대기 ${pendingCount}명`} /> : null}
            </NavLink>
          ))}
        </div>
        {/* 모바일에서 이름 표시 줄의 높이를 시안과 같게 두려고 위아래 음수 여백으로 버튼 높이를 줄 높이에서 뺀다. */}
        <div className="order-2 -my-1.5 flex-none min-[641px]:order-3 min-[641px]:my-0">
          {me.role === 'anon' ? (
            <NavLink to="/login" className={`${tabClass} ${currentClass}`}>
              로그인
            </NavLink>
          ) : (
            <button type="button" className={`${tabClass} border-0 text-bg`} onClick={() => void onLogout()}>
              로그아웃
            </button>
          )}
        </div>
      </Container>
    </nav>
  );
}
