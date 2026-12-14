import { ButtonLink } from '../../components/button';
import { Container } from '../../components/layout';
import { JoinButton } from '../../shell/join-button';

/** 시안 #v-home의 히어로 머리. 동문 얼굴, 숫자, 소식 목록은 다음 단계에서 채운다. */
export function HomeView() {
  return (
    <section className="bg-ink text-bg">
      <Container className="grid grid-cols-1 items-center gap-[clamp(24px,4vw,56px)] py-[clamp(32px,5vw,64px)] min-[821px]:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div>
          <p className="mb-2.5 font-bold text-brick">GMEP Alumni</p>
          <h1 className="text-[clamp(36px,5.4vw,56px)] font-extrabold">GMEP Hej 동문회</h1>
          <p className="mt-4 mb-[26px] max-w-[30em] text-[18px] opacity-85">
            GMEP(Global Market Expansion Program) Hej 프로그램을 함께한 기업인들이 서로의 명함, 성과, 활동 기록을
            나누는 곳입니다. 대표가 아니어도 참여 기업 구성원이면 함께할 수 있습니다. 기수와 프로그램 지역이 달라도
            모두 한 동문입니다. 회원가입 후 운영진 승인을 거쳐 이용할 수 있습니다.
          </p>
          <div className="flex flex-wrap gap-2.5">
            <JoinButton onInk />
            <ButtonLink to="/members" onInk>
              동문 찾기
            </ButtonLink>
          </div>
        </div>
      </Container>
    </section>
  );
}
