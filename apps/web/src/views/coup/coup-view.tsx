import type { CoupAchievement, CoupCategory, CoupKind, CoupOpportunity, CoupPerson, MemberCard } from '@gmep-hej/contracts';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError } from '../../api/client';
import { listCoupAchievements, listCoupOpportunities, setCoupInterest } from '../../api/news-coup';
import { Avatar } from '../../components/avatar';
import { Button, IconButton } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { FormActions, FormError } from '../../components/field';
import { Page, PageHeader, RuleNotice } from '../../components/layout';
import { PressedGroup, ToggleButton } from '../../components/pressed-group';
import { useToast } from '../../components/toast';
import { failureOf, isAbort } from '../../forms/validation';
import { isMemberRole, useSession } from '../../session/session';
import { AccessGate } from '../../shell/access-gate';
import { MemberProfileDialog } from '../members/member-profile-dialog';
import { personLabel, safeHttpsUrl } from '../news/news-labels';
import { AchievementCard } from './achievement-card';
import { coupCategoryLabels, coupCategoryOrder } from './coup-labels';
import { CoupFormDialog } from './coup-form-dialog';
import { InterestedDialog } from './interested-dialog';
import { OpportunityCard } from './opportunity-card';

const modeOptions = [
  { value: 'opportunity' as const, label: '함께할 기회' },
  { value: 'achievement' as const, label: '함께 해낸 성과' },
];

/** 프로필 대화상자는 명부 카드 모양을 받으므로 아는 필드만 채운다. 나머지는 프로필 조회가 채운다. */
function personToCard(person: CoupPerson): MemberCard {
  return {
    id: person.id,
    name: person.name,
    cohortId: '',
    cohortLabel: '',
    company: person.company,
    title: null,
    field: null,
    city: null,
    offer: null,
    photoUrl: person.photoUrl,
  };
}

type Editing = { post: CoupOpportunity | CoupAchievement | null } | null;

export function CoupView() {
  const { me } = useSession();
  const [mode, setMode] = useState<CoupKind>('opportunity');
  const [editing, setEditing] = useState<Editing>(null);
  const [reload, setReload] = useState(0);
  const [interestedOf, setInterestedOf] = useState<CoupOpportunity | null>(null);
  const [profile, setProfile] = useState<MemberCard | null>(null);

  const handlers: ListHandlers = {
    reload,
    onEdit: (post) => setEditing({ post }),
    onOpenProfile: setProfile,
    onOpenInterested: setInterestedOf,
  };

  return (
    <Page>
      <PageHeader
        title="Co-up"
        description="정부지원사업, R&D 과제, 컨소시엄·공동입찰, 전시회 공동관, 실증 현장, 해외 진출처럼 혼자보다 같이 들어가면 유리한 일에 함께할 동문을 찾는 곳입니다."
        actions={
          isMemberRole(me) ? (
            <Button variant="primary" onClick={() => setEditing({ post: null })}>
              {mode === 'opportunity' ? '파트너 찾기 올리기' : '성과 공유하기'}
            </Button>
          ) : null
        }
      />
      <AccessGate area="coup">
        <RuleNotice title="운영 원칙">
          단순 홍보·영업 글은 올리지 않습니다(정관 제19조). 회사와 제품 소개는 동문수첩의 내 프로필에 적어 주세요. 여기에는 함께
          들어갈 사업과 필요한 역할을 구체적으로 적습니다.
        </RuleNotice>
        <PressedGroup label="Co-up 보기" variant="segmented" options={modeOptions} value={mode} onChange={setMode} />
        {mode === 'opportunity' ? <OpportunityList {...handlers} /> : <AchievementList {...handlers} />}
        <CoupFormDialog
          open={editing !== null}
          post={editing?.post ?? null}
          defaultKind={mode}
          onClose={() => setEditing(null)}
          onChanged={(kind) => {
            setMode(kind);
            setReload((n) => n + 1);
          }}
        />
        <InterestedDialog
          coup={interestedOf}
          onClose={() => setInterestedOf(null)}
          onOpenProfile={(member) => {
            setInterestedOf(null);
            setProfile(member);
          }}
        />
        <MemberProfileDialog member={profile} onClose={() => setProfile(null)} />
      </AccessGate>
    </Page>
  );
}

type ListHandlers = {
  reload: number;
  onEdit: (post: CoupOpportunity | CoupAchievement) => void;
  onOpenProfile: (member: MemberCard) => void;
  onOpenInterested: (post: CoupOpportunity) => void;
};

/** 목록 불러오기: 불러오는 중, 실패와 다시 불러오기, 세션이 끝났으면 로그인 상태 다시 조회 */
function useList<T>(load: (signal: AbortSignal) => Promise<T[]>, reload: number) {
  const { refresh } = useSession();
  const [items, setItems] = useState<T[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(
      (list) => {
        setItems(list);
        setError(null);
      },
      (cause: unknown) => {
        if (isAbort(cause) || controller.signal.aborted) return;
        if (cause instanceof ApiError && (cause.code === 'unauthenticated' || cause.code === 'forbidden')) void refresh();
        setError(failureOf(cause).message);
      },
    );
    return () => controller.abort();
  }, [load, reload, attempt, refresh]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { items, setItems, error, retry };
}

function LoadingOrError({ error, retry }: { error: string | null; retry: () => void }) {
  return error ? (
    <div>
      <FormError>{error}</FormError>
      <FormActions>
        <Button onClick={retry}>다시 불러오기</Button>
      </FormActions>
    </div>
  ) : (
    <EmptyState>불러오는 중…</EmptyState>
  );
}

type CategoryFilter = 'all' | CoupCategory;

function OpportunityList({ reload, onEdit, onOpenProfile, onOpenInterested }: ListHandlers) {
  const toast = useToast();
  const { items, setItems, error, retry } = useList(listCoupOpportunities, reload);
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [pending, setPending] = useState<string | null>(null);

  const options = useMemo(() => {
    const list = items ?? [];
    return [
      { value: 'all' as const, label: `전체 ${list.length}` },
      ...coupCategoryOrder.map((value) => ({
        value,
        label: `${coupCategoryLabels[value]} ${list.filter((item) => item.category === value).length}`,
      })),
    ];
  }, [items]);

  if (items === null) return <LoadingOrError error={error} retry={retry} />;
  const shown = items.filter((item) => category === 'all' || item.category === category);

  async function toggle(item: CoupOpportunity, interested: boolean) {
    setPending(item.id);
    try {
      const result = await setCoupInterest(item.id, interested);
      setItems((list) =>
        (list ?? []).map((entry) =>
          entry.id === item.id ? { ...entry, interestedByMe: result.interested, interestCount: result.interestCount } : entry,
        ),
      );
      if (result.interested) toast('관심을 표시했습니다. 글쓴이가 연락할 수 있습니다.');
    } catch (cause) {
      toast(failureOf(cause).message ?? '저장하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      setPending(null);
    }
  }

  return (
    <>
      <PressedGroup label="사업 유형" options={options} value={category} onChange={setCategory} />
      {shown.length === 0 ? (
        <EmptyState>
          {items.length === 0
            ? '아직 올라온 기회가 없습니다. 준비 중인 지원사업이나 컨소시엄이 있다면 함께할 동문을 찾아보세요.'
            : '해당하는 기회가 없습니다.'}
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {shown.map((item) => (
            <li key={item.id}>
              <OpportunityCard
                item={item}
                side={
                  <>
                    <Poster person={item.author} onOpen={onOpenProfile} />
                    {item.isMine ? null : (
                      <ToggleButton
                        pressed={item.interestedByMe}
                        disabled={item.recruitStatus !== 'open' || pending === item.id}
                        onPressedChange={(next) => void toggle(item, next)}
                      >
                        {item.interestedByMe ? '함께하고 싶어요 ✓' : '함께하고 싶어요'}
                      </ToggleButton>
                    )}
                    <InterestSummary item={item} onOpen={() => onOpenInterested(item)} />
                  </>
                }
                actions={
                  <>
                    {safeHttpsUrl(item.url) ? (
                      <a
                        href={safeHttpsUrl(item.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center rounded-lg px-2 text-[14px] font-semibold text-brick no-underline hover:bg-soft"
                      >
                        공고 보기
                      </a>
                    ) : null}
                    {item.canEdit ? (
                      <IconButton onClick={() => onEdit(item)} aria-label={`${item.title} 수정`}>
                        수정
                      </IconButton>
                    ) : null}
                  </>
                }
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Poster({ person, onOpen }: { person: CoupPerson | null; onOpen: (member: MemberCard) => void }) {
  if (person === null) return <span className="text-[14px] font-semibold text-mute">{personLabel(null)}</span>;
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      className="flex items-center gap-2 border-0 bg-transparent p-0 text-right text-[14px] font-semibold"
      onClick={() => onOpen(personToCard(person))}
    >
      <Avatar name={person.name} photoUrl={person.photoUrl} size={32} />
      {personLabel(person)}
    </button>
  );
}

/** 관심 수. 작성자와 관리자에게는 명단 버튼을 둔다(시안은 이름을 바로 나열한다). */
function InterestSummary({ item, onOpen }: { item: CoupOpportunity; onOpen: () => void }) {
  if (item.interestCount === 0) {
    return <div className="max-w-[16em] text-[13px] text-mute min-[641px]:text-right">아직 관심 표시가 없습니다</div>;
  }
  return (
    <div className="max-w-[16em] text-[13px] text-mute min-[641px]:text-right">
      관심 {item.interestCount}명
      {item.canEdit ? (
        <IconButton className="ml-1 min-h-7 min-w-0 px-1 text-[13px]" aria-haspopup="dialog" onClick={onOpen}>
          명단 보기
        </IconButton>
      ) : null}
    </div>
  );
}

function AchievementList({ reload, onEdit }: ListHandlers) {
  const { items, error, retry } = useList(listCoupAchievements, reload);
  if (items === null) return <LoadingOrError error={error} retry={retry} />;
  if (items.length === 0) return <EmptyState>동문과 함께 선정·수주한 사업이 생기면 여기에 남겨 주세요.</EmptyState>;
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-4">
      {items.map((item) => (
        <li key={item.id} className="flex">
          <div className="flex w-full flex-col">
            <AchievementCard
              item={item}
              actions={
                item.canEdit ? (
                  <IconButton onClick={() => onEdit(item)} aria-label={`${item.title} 수정`}>
                    수정
                  </IconButton>
                ) : null
              }
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
