import type { MemberCard } from '@gmep-hej/contracts';
import { useEffect, useId, useMemo, useState } from 'react';
import { listMembers } from '../../api/members';
import { failureOf, isAbort } from '../../forms/validation';

export type PartnerPickerProps = {
  selected: readonly string[];
  onChange: (ids: string[]) => void;
  error?: string;
};

/** 시안 #pick: 승인 동문을 이름·회사로 찾아 체크한다. 고른 동문을 위에, 나머지는 이름순으로 둔다. */
export function PartnerPicker({ selected, onChange, error }: PartnerPickerProps) {
  const id = useId();
  const [members, setMembers] = useState<MemberCard[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    listMembers(controller.signal).then(setMembers, (cause: unknown) => {
      if (isAbort(cause) || controller.signal.aborted) return;
      setLoadError(failureOf(cause).message);
    });
    return () => controller.abort();
  }, []);

  const chosen = useMemo(() => new Set(selected), [selected]);
  const normalized = query.trim().toLowerCase();
  const shown = useMemo(
    () =>
      (members ?? [])
        .filter((m) => chosen.has(m.id) || normalized === '' || [m.name, m.company ?? ''].join(' ').toLowerCase().includes(normalized))
        .sort((a, b) => Number(chosen.has(b.id)) - Number(chosen.has(a.id)) || a.name.localeCompare(b.name, 'ko')),
    [members, chosen, normalized],
  );

  function toggle(memberId: string, checked: boolean) {
    onChange(checked ? [...selected, memberId] : selected.filter((value) => value !== memberId));
  }

  return (
    <div className="col-span-full flex flex-col gap-1 text-[14px] font-semibold" role="group" aria-labelledby={`${id}-label`}>
      <span id={`${id}-label`}>
        함께한 동문*{' '}
        <span className="font-normal text-mute">{selected.length > 0 ? `${selected.length}명 선택` : ''}</span>
      </span>
      <input
        type="search"
        aria-label="함께한 동문 찾기"
        placeholder="동문 이름·회사로 찾기"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        className="my-1.5 min-h-11 w-full rounded-lg border-[1.5px] border-line bg-bg px-3 py-2 text-[16px] font-normal"
      />
      <div
        className="max-h-[220px] overflow-auto rounded-lg border-[1.5px] border-line bg-bg px-2.5 py-1"
        aria-invalid={error ? true : undefined}
      >
        {members === null ? (
          <p className="my-2 font-normal text-mute">{loadError ?? '동문 명부를 불러오는 중…'}</p>
        ) : shown.length === 0 ? (
          <p className="my-2 font-normal text-mute">승인된 동문이 없습니다.</p>
        ) : (
          shown.map((member) => (
            <label key={member.id} className="flex min-h-10 items-center gap-2.5 text-[15px] font-normal">
              <input
                type="checkbox"
                className="size-5"
                checked={chosen.has(member.id)}
                onChange={(event) => toggle(member.id, event.target.checked)}
              />
              {member.name}
              {member.company ? <span className="text-mute">· {member.company}</span> : null}
            </label>
          ))
        )}
      </div>
      {error ? <span className="text-[14px] font-normal text-brick">{error}</span> : null}
    </div>
  );
}
