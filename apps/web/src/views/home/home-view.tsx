import { ButtonLink } from '../../components/button';
import { Container } from '../../components/layout';
import { isMemberRole, useSession } from '../../session/session';
import { JoinButton } from '../../shell/join-button';

const introduction =
  'GMEP(Global Market Expansion Program) Hej 프로그램을 함께한 기업인들이 서로의 명함, 성과, 활동 기록을 나누는 곳입니다. 대표가 아니어도 참여 기업 구성원이면 함께할 수 있습니다. 기수와 프로그램 지역이 달라도 모두 한 동문입니다. 회원가입 후 운영진 승인을 거쳐 이용할 수 있습니다.';

/**
 * 시안 #v-home의 히어로 머리. 비로그인과 승인 대기자는 게시물을 볼 수 없으므로 숫자·소식·Co-up·동문 정보를 넣지 않는다.
 * 비로그인: 소개 문구와 회원가입·로그인 버튼. 승인 대기(반려 포함): 승인 대기 안내만.
 * 승인 동문·관리자: 소개 문구와 가입 상태 버튼. 동문 얼굴, 숫자, 소식 목록은 다음 단계에서 채운다.
 */
export function HomeView() {
  const { state, me } = useSession();
  const waiting = state !== 'loading' && me.role === 'pending';

  return (
    <section className="bg-ink text-bg">
      <Container className="grid grid-cols-1 items-center gap-[clamp(24px,4vw,56px)] py-[clamp(32px,5vw,64px)] min-[821px]:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div>
          <p className="mb-2.5 font-bold text-brick">GMEP Alumni</p>
          <h1 className="text-[clamp(36px,5.4vw,56px)] font-extrabold">GMEP Hej 동문회</h1>
          {waiting ? (
            <>
              <h2 className="mt-6 text-[24px] font-bold">
                {me.status === 'rejected' ? '가입 신청이 반려되었습니다' : '가입 승인을 기다리고 있습니다'}
              </h2>
              <p className="mt-1.5 mb-[26px] max-w-[30em] text-[18px] opacity-85">
                {me.status === 'rejected'
                  ? '신청 내용을 고쳐 다시 신청할 수 있습니다. 궁금한 점은 운영진에게 문의해 주세요.'
                  : '운영진이 승인하면 동문 명부, 소식, Co-up, 활동사진, 정관, 회비를 볼 수 있습니다. 신청 내용은 언제든 고칠 수 있습니다.'}
              </p>
              <JoinButton onInk />
            </>
          ) : (
            <>
              <p className="mt-4 mb-[26px] max-w-[30em] text-[18px] opacity-85">{introduction}</p>
              {state === 'loading' ? null : isMemberRole(me) ? (
                <div className="flex flex-wrap gap-2.5">
                  <JoinButton onInk />
                  <ButtonLink to="/members" onInk>
                    동문 찾기
                  </ButtonLink>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2.5">
                  <ButtonLink to="/join" variant="primary" onInk>
                    회원가입
                  </ButtonLink>
                  <ButtonLink to="/login" onInk>
                    로그인
                  </ButtonLink>
                </div>
              )}
            </>
          )}
        </div>
      </Container>
    </section>
  );
}
