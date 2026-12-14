import type { MeResponse } from '@gmep-hej/contracts';
import type { ReactNode } from 'react';
import { useLocation } from 'react-router';
import { ButtonLink } from '../components/button';
import { EmptyState } from '../components/empty-state';
import { LockPanel } from '../components/layout';
import { isAdmin, isMemberRole, useSession } from '../session/session';

/** 접근 안내가 필요한 화면. 안내 제목의 주어를 정한다. */
export type GatedArea = 'members' | 'news' | 'coup' | 'photos' | 'bylaws' | 'dues' | 'admin';

const adminOnlyAreas: GatedArea[] = ['admin', 'dues'];

const subject: Record<GatedArea, string> = {
  members: '동문 명부는',
  news: '동문 소식은',
  coup: 'Co-up은',
  photos: '활동사진은',
  bylaws: '정관은',
  dues: '회비 안내는',
  admin: '관리 화면은',
};

const pendingDescription: Record<GatedArea, string> = {
  members: '운영진이 승인하면 동문 명부와 연락처를 볼 수 있습니다. 신청 내용은 언제든 고칠 수 있습니다.',
  news: '운영진이 승인하면 동문의 언론보도와 투자유치 소식을 볼 수 있습니다. 신청 내용은 언제든 고칠 수 있습니다.',
  coup: '운영진이 승인하면 Co-up 기회와 성과를 보고 올릴 수 있습니다. 신청 내용은 언제든 고칠 수 있습니다.',
  photos: '운영진이 승인하면 활동사진을 보고 올릴 수 있습니다. 신청 내용은 언제든 고칠 수 있습니다.',
  bylaws: '운영진이 승인하면 동문회 정관을 볼 수 있습니다. 신청 내용은 언제든 고칠 수 있습니다.',
  dues: '회비 화면은 관리자 권한이 있는 운영진에게만 보입니다.',
  admin: '관리 화면은 관리자 권한이 있는 운영진에게만 보입니다.',
};

export type AccessNoticeProps = { area: GatedArea; me: MeResponse };

/** 시안 #mlock: 권한이 없는 역할에게 보여 주는 안내 상자. */
export function AccessNotice({ area, me }: AccessNoticeProps) {
  const { pathname } = useLocation();
  if (me.role === 'anon') {
    return (
      <LockPanel
        title={adminOnlyAreas.includes(area) ? `${subject[area]} 관리자에게만 열립니다` : `${subject[area]} 승인된 동문에게만 열립니다`}
        description={
          adminOnlyAreas.includes(area)
            ? '관리자 계정으로 로그인해 주세요.'
            : '회원가입하면 운영진 확인 후 함께할 수 있습니다. 이미 가입했다면 로그인해 주세요.'
        }
        actions={
          <>
            {adminOnlyAreas.includes(area) ? null : (
              <ButtonLink to="/join" variant="primary" onInk>
                회원가입
              </ButtonLink>
            )}
            {/* 로그인 화면이 로그인 뒤 이 화면으로 돌아오도록 경로를 넘긴다. */}
            <ButtonLink to="/login" state={{ from: pathname }} onInk>
              로그인
            </ButtonLink>
          </>
        }
      />
    );
  }
  if (adminOnlyAreas.includes(area)) {
    return <LockPanel title={`${subject[area]} 관리자에게만 열립니다`} description={pendingDescription.admin} />;
  }
  if (me.status === 'rejected') {
    return (
      <LockPanel
        title="가입 신청이 반려되었습니다"
        description="신청 내용을 고쳐 다시 신청할 수 있습니다. 궁금한 점은 운영진에게 문의해 주세요."
        actions={
          <ButtonLink to="/join" variant="primary" onInk>
            신청 내용 수정
          </ButtonLink>
        }
      />
    );
  }
  return (
    <LockPanel
      title="가입 승인을 기다리고 있습니다"
      description={pendingDescription[area]}
      actions={
        <ButtonLink to="/join" onInk>
          신청 내용 수정
        </ButtonLink>
      }
    />
  );
}

function allowed(area: GatedArea, me: MeResponse): boolean {
  return area === 'admin' || area === 'dues' ? isAdmin(me) : isMemberRole(me);
}

export type AccessGateProps = { area: GatedArea; children: ReactNode };

/**
 * 역할이 맞으면 children을, 아니면 접근 안내를 보여 준다. 화면 편의 기능이며 권한 판정은 API가 한다.
 * 화면 머리는 이 컴포넌트 바깥에 두어 안내와 함께 보이게 한다.
 */
export function AccessGate({ area, children }: AccessGateProps) {
  const { state, me } = useSession();
  if (state === 'loading') return <EmptyState>로그인 정보를 확인하는 중…</EmptyState>;
  if (!allowed(area, me)) return <AccessNotice area={area} me={me} />;
  return <>{children}</>;
}
