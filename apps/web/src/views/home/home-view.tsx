import type { HomeSummaryResponse, MemberCard } from '@gmep-hej/contracts';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ApiError } from '../../api/client';
import { getHomeSummary } from '../../api/news-coup';
import { Avatar } from '../../components/avatar';
import { ButtonLink } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { Container, SectionHeader } from '../../components/layout';
import { useToast } from '../../components/toast';
import { failureOf, isAbort } from '../../forms/validation';
import { isMemberRole, useSession } from '../../session/session';
import { JoinButton } from '../../shell/join-button';
import { OpportunityCard } from '../coup/opportunity-card';
import { MemberProfileDialog } from '../members/member-profile-dialog';
import { safeHttpsUrl } from '../news/news-labels';
import { NewsRow } from '../news/news-row';
import { HomeFaces } from './home-faces';

const introduction =
  'GMEP(Global Market Expansion Program) Hej 프로그램을 함께한 기업인들이 서로의 명함, 성과, 활동 기록을 나누는 곳입니다. 대표가 아니어도 참여 기업 구성원이면 함께할 수 있습니다. 기수와 프로그램 지역이 달라도 모두 한 동문입니다. 회원가입 후 운영진 승인을 거쳐 이용할 수 있습니다.';

/** 시안 홈에서 새로 합류한 동문으로 보여 주는 수 */
const newcomerCount = 4;

/**
 * 시안 #v-home. 비로그인과 승인 대기자는 게시물을 볼 수 없으므로 숫자·소식·Co-up·동문 정보를 넣지 않는다.
 * 비로그인: 소개 문구와 회원가입·로그인 버튼. 승인 대기(반려 포함): 승인 대기 안내만.
 * 승인 동문·관리자: 소개 문구, 가입 상태 버튼, 동문 얼굴, 숫자 4개, 최근 소식, 모집 중 Co-up, 새 동문, 활동사진.
 */
export function HomeView() {
  const { state, me } = useSession();
  const waiting = state !== 'loading' && me.role === 'pending';
  const member = state !== 'loading' && isMemberRole(me);

  return member ? (
    <MemberHome />
  ) : (
    <section className="bg-ink text-bg">
      <Container className="grid grid-cols-1 items-center gap-[clamp(24px,4vw,56px)] py-[clamp(32px,5vw,64px)] min-[821px]:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div>
          <HeroTitle />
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
              {state === 'loading' ? null : (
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

function HeroTitle() {
  return (
    <>
      <p className="mb-2.5 font-bold text-brick">GMEP Alumni</p>
      <h1 className="text-[clamp(36px,5.4vw,56px)] font-extrabold">GMEP Hej 동문회</h1>
    </>
  );
}

function MemberHome() {
  const { refresh } = useSession();
  const toast = useToast();
  const [summary, setSummary] = useState<HomeSummaryResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [profile, setProfile] = useState<MemberCard | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getHomeSummary(controller.signal).then(setSummary, (cause: unknown) => {
      if (isAbort(cause) || controller.signal.aborted) return;
      if (cause instanceof ApiError && (cause.code === 'unauthenticated' || cause.code === 'forbidden')) void refresh();
      setFailed(true);
      toast(failureOf(cause).message ?? '불러오지 못했습니다.');
    });
    return () => controller.abort();
  }, [refresh, toast]);

  const loadingText = failed ? '불러오지 못했습니다.' : '불러오는 중…';

  return (
    <>
      <section className="bg-ink text-bg">
        <Container className="grid grid-cols-1 items-center gap-[clamp(24px,4vw,56px)] py-[clamp(32px,5vw,64px)] min-[821px]:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div>
            <HeroTitle />
            <p className="mt-4 mb-[26px] max-w-[30em] text-[18px] opacity-85">{introduction}</p>
            <div className="flex flex-wrap gap-2.5">
              <JoinButton onInk />
              <ButtonLink to="/members" onInk>
                동문 찾기
              </ButtonLink>
            </div>
          </div>
          <div>
            {summary ? <HomeFaces members={summary.recentMembers} total={summary.counts.members} onOpen={setProfile} /> : null}
            <p className="mt-3.5 text-[14px] opacity-70">
              {summary === null
                ? failed
                  ? ''
                  : '동문 명부를 불러오는 중…'
                : summary.counts.members > 0
                  ? `지금까지 ${summary.counts.members}명의 동문이 함께하고 있습니다. 얼굴을 누르면 프로필이 열립니다.`
                  : '아직 승인된 동문이 없습니다. 가입하면 첫 번째 얼굴로 여기 떠오릅니다.'}
            </p>
          </div>
        </Container>
      </section>
      <nav aria-label="동문회 숫자" className="grid grid-cols-2 border-b-[1.5px] border-ink bg-panel min-[601px]:grid-cols-4">
        <Stat to="/members" label="등록 동문" value={summary?.counts.members} unit="명" accent />
        <Stat to="/news?kind=press" label="언론보도" value={summary?.counts.press} unit="건" />
        <Stat to="/news?kind=investment" label="투자유치" value={summary?.counts.investment} unit="건" />
        <Stat to="/coup" label="Co-up 모집·성과" value={summary?.counts.coup} unit="건" />
      </nav>
      <Container className="grid grid-cols-1 gap-[clamp(24px,4vw,56px)] pt-11 pb-[72px] min-[861px]:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div>
          <SectionHeader title="최근 동문 소식" link={{ to: '/news', label: '전체 보기' }} />
          <HomeList
            items={summary?.recentNews}
            loading={loadingText}
            empty="아직 등록된 소식이 없습니다. 기사나 투자 소식을 올리면 여기와 위의 숫자에 반영됩니다."
          >
            {(items) => (
              <ul>
                {items.map((item) => (
                  <NewsRow key={item.id} item={item} compact />
                ))}
              </ul>
            )}
          </HomeList>
        </div>
        <div className="flex flex-col gap-9">
          <div>
            <SectionHeader title="파트너 모집 중인 Co-up" link={{ to: '/coup', label: '전체 보기' }} />
            <HomeList items={summary?.openOpportunities} loading={loadingText} empty="모집 중인 Co-up이 없습니다.">
              {(items) => (
                <ul>
                  {items.map((item) => (
                    <li key={item.id}>
                      <Link to="/coup" className="block text-ink no-underline">
                        <OpportunityCard item={item} compact />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </HomeList>
          </div>
          <div>
            <SectionHeader title="새로 합류한 동문" link={{ to: '/members', label: '동문수첩' }} />
            <HomeList
              items={summary?.recentMembers.slice(0, newcomerCount)}
              loading={loadingText}
              empty="아직 승인된 동문이 없습니다."
            >
              {(items) => (
                <ul>
                  {items.map((m) => (
                    <li key={m.id}>
                      <button
                        type="button"
                        aria-haspopup="dialog"
                        className="flex w-full items-center gap-3 border-0 border-b border-line bg-transparent py-3 text-left"
                        onClick={() => setProfile(m)}
                      >
                        <Avatar name={m.name} photoUrl={m.photoUrl} size={40} />
                        <span>
                          <b className="block text-[15px]">{m.name}</b>
                          <small className="text-[14px] text-mute">{[m.company, m.cohortLabel].filter(Boolean).join(' · ')}</small>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </HomeList>
          </div>
          <div>
            <SectionHeader title="활동사진" link={{ to: '/photos', label: '앨범 보기' }} />
            <HomeList items={summary?.recentPhotos} loading={loadingText} empty="아직 올라온 사진이 없습니다.">
              {(items) => (
                <ul className="mt-3 grid grid-cols-3 gap-1.5">
                  {items.map((photo) => (
                    <li key={photo.id}>
                      <Link
                        to="/photos"
                        aria-label={photo.eventName}
                        className="block aspect-square overflow-hidden rounded-md bg-soft"
                      >
                        {safeHttpsUrl(photo.photoUrl) ? (
                          <img loading="lazy" src={safeHttpsUrl(photo.photoUrl)} alt="" className="block size-full object-cover" />
                        ) : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </HomeList>
          </div>
        </div>
      </Container>
      <MemberProfileDialog member={profile} onClose={() => setProfile(null)} />
    </>
  );
}

function Stat({ to, label, value, unit, accent = false }: { to: string; label: string; value: number | undefined; unit: string; accent?: boolean }) {
  return (
    <Link
      to={to}
      className="flex flex-col gap-1.5 border-line px-[clamp(14px,3vw,28px)] py-6 text-ink no-underline not-last:border-r hover:bg-soft max-[600px]:nth-2:border-r-0 max-[600px]:nth-[-n+2]:border-b"
    >
      <span className="text-[15px] font-semibold text-mute">{label}</span>
      <b className={`text-[clamp(34px,5vw,52px)] leading-none font-extrabold ${accent ? 'text-brick' : ''}`}>
        {value === undefined ? '–' : value}
        {value === undefined ? null : <small className="ml-1 text-[0.4em] font-semibold text-mute">{unit}</small>}
      </b>
    </Link>
  );
}

function HomeList<T>({
  items,
  loading,
  empty,
  children,
}: {
  items: readonly T[] | undefined;
  loading: string;
  empty: string;
  children: (items: readonly T[]) => ReactNode;
}) {
  if (items === undefined) return <EmptyState>{loading}</EmptyState>;
  if (items.length === 0) return <EmptyState>{empty}</EmptyState>;
  return <>{children(items)}</>;
}
