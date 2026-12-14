import type { Cohort, MemberCard } from '@gmep-hej/contracts';
import { useEffect, useMemo, useState } from 'react';
import { listCohorts } from '../../api/cohorts';
import { ApiError } from '../../api/client';
import { listMembers } from '../../api/members';
import { Avatar } from '../../components/avatar';
import { Button } from '../../components/button';
import { Card } from '../../components/card';
import { EmptyState } from '../../components/empty-state';
import { FormActions, FormError, Toolbar, ToolbarInput } from '../../components/field';
import { PressedGroup } from '../../components/pressed-group';
import { Tag } from '../../components/tag';
import { failureOf, isAbort } from '../../forms/validation';
import { useSession } from '../../session/session';
import { ALL_COHORTS, cohortOptions, filterMembers } from './member-filter';
import { MemberProfileDialog } from './member-profile-dialog';

type Loaded = { members: MemberCard[]; cohorts: Cohort[] };

/** 동문 명부: 검색, 기수 필터, 카드 목록, 프로필 상세 대화상자. */
export function MemberDirectory() {
  const { refresh } = useSession();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [cohortId, setCohortId] = useState(ALL_COHORTS);
  const [selected, setSelected] = useState<MemberCard | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    // 기수 목록은 칩 순서에만 쓰므로 실패해도 명부를 보여 준다.
    const cohorts = listCohorts(controller.signal).catch(() => [] as Cohort[]);
    Promise.all([listMembers(controller.signal), cohorts]).then(
      ([members, cohortList]) => {
        setLoaded({ members, cohorts: cohortList });
        setError(null);
      },
      (cause: unknown) => {
        if (isAbort(cause) || controller.signal.aborted) return;
        // 세션이 끝났거나 승인이 취소되었으면 로그인 상태를 다시 조회해 접근 안내로 바꾼다.
        if (cause instanceof ApiError && (cause.code === 'unauthenticated' || cause.code === 'forbidden')) void refresh();
        setError(failureOf(cause).message);
      },
    );
    return () => controller.abort();
  }, [attempt, refresh]);

  const options = useMemo(() => (loaded ? cohortOptions(loaded.cohorts, loaded.members) : []), [loaded]);
  const shown = useMemo(
    () => (loaded ? filterMembers(loaded.members, { query, cohortId }) : []),
    [loaded, query, cohortId],
  );

  if (!loaded) {
    return error ? (
      <div>
        <FormError>{error}</FormError>
        <FormActions>
          <Button onClick={() => setAttempt((n) => n + 1)}>다시 불러오기</Button>
        </FormActions>
      </div>
    ) : (
      <EmptyState>동문 명부를 불러오는 중…</EmptyState>
    );
  }

  if (loaded.members.length === 0) return <EmptyState>아직 승인된 동문이 없습니다.</EmptyState>;

  const filtered = query.trim() !== '' || cohortId !== ALL_COHORTS;

  return (
    <>
      <Toolbar>
        <ToolbarInput
          type="search"
          aria-label="동문 검색"
          placeholder="이름·회사·분야·지역·협업 역량으로 검색"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </Toolbar>
      <PressedGroup label="기수" options={options} value={cohortId} onChange={setCohortId} />
      <p className="mb-3 text-[14px] text-mute" aria-live="polite">
        {filtered ? `${shown.length}명 찾음` : `동문 ${shown.length}명`}
      </p>
      {shown.length === 0 ? (
        <EmptyState>
          조건에 맞는 동문이 없습니다. 검색어를 줄이거나 다른 기수를 골라 보세요.{' '}
          <button
            type="button"
            className="border-0 bg-transparent p-0 font-semibold text-brick underline"
            onClick={() => {
              setQuery('');
              setCohortId(ALL_COHORTS);
            }}
          >
            조건 지우기
          </button>
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))] gap-3">
          {shown.map((member) => (
            <li key={member.id}>
              <MemberCardButton member={member} onOpen={() => setSelected(member)} />
            </li>
          ))}
        </ul>
      )}
      <MemberProfileDialog member={selected} onClose={() => setSelected(null)} />
    </>
  );
}

function MemberCardButton({ member, onOpen }: { member: MemberCard; onOpen: () => void }) {
  const work = [member.company, member.title].filter(Boolean).join(' · ');
  return (
    <Card hoverable className="h-full">
      <button
        type="button"
        aria-haspopup="dialog"
        className="flex h-full w-full items-start gap-3.5 rounded-xl border-0 bg-transparent p-4 text-left"
        onClick={onOpen}
      >
        <Avatar name={member.name} photoUrl={member.photoUrl} />
        <span className="block min-w-0">
          <b className="block text-[18px]">{member.name}</b>
          {work ? <span className="block text-[14px] text-mute">{work}</span> : null}
          <span className="block">
            <Tag tone="strong">{member.cohortLabel}</Tag>
            {member.field ? <Tag>{member.field}</Tag> : null}
            {member.city ? <Tag>{member.city}</Tag> : null}
          </span>
          {member.offer ? <span className="mt-2 line-clamp-2 block text-[14px]">{member.offer}</span> : null}
        </span>
      </button>
    </Card>
  );
}
