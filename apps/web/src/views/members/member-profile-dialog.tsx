import type { MemberCard, MemberProfile } from '@gmep-hej/contracts';
import { useEffect, useState, type ReactNode } from 'react';
import { getMemberProfile } from '../../api/members';
import { Avatar } from '../../components/avatar';
import { Button, IconButton } from '../../components/button';
import { Dialog } from '../../components/dialog';
import { EmptyState } from '../../components/empty-state';
import { FormActions, FormError } from '../../components/field';
import { Tag } from '../../components/tag';
import { useToast } from '../../components/toast';
import { failureOf, isAbort } from '../../forms/validation';

export type MemberProfileDialogProps = {
  /** 연 카드의 동문. null이면 닫혀 있다. */
  member: MemberCard | null;
  onClose: () => void;
};

/** 시안의 프로필 상세: 연락처(복사), 한 줄 소개, 회사·제품 소개, 협업 역량. */
export function MemberProfileDialog({ member, onClose }: MemberProfileDialogProps) {
  return (
    <Dialog open={member !== null} onClose={onClose} title={member?.name}>
      {member ? <ProfileBody key={member.id} member={member} onClose={onClose} /> : null}
    </Dialog>
  );
}

function ProfileBody({ member, onClose }: { member: MemberCard; onClose: () => void }) {
  const [profile, setProfile] = useState<MemberProfile | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getMemberProfile(member.id, controller.signal).then(setProfile, (cause: unknown) => {
      if (isAbort(cause) || controller.signal.aborted) return;
      setError(failureOf(cause).message);
    });
    return () => controller.abort();
  }, [member.id]);

  const shown = profile ?? member;
  const work = [shown.company, shown.title].filter(Boolean).join(' · ');

  return (
    <>
      <div className="flex items-center gap-4">
        <Avatar name={shown.name} photoUrl={shown.photoUrl} size={76} />
        <div className="min-w-0">
          {work ? <p className="font-semibold">{work}</p> : null}
          <Tag tone="strong">{shown.cohortLabel}</Tag>
          {shown.field ? <Tag>{shown.field}</Tag> : null}
          {shown.city ? <Tag>{shown.city}</Tag> : null}
        </div>
      </div>
      {profile ? (
        <ProfileDetail profile={profile} />
      ) : error ? (
        <FormError>{error}</FormError>
      ) : (
        <EmptyState>프로필을 불러오는 중…</EmptyState>
      )}
      <FormActions>
        <Button onClick={onClose}>닫기</Button>
      </FormActions>
    </>
  );
}

function ProfileDetail({ profile }: { profile: MemberProfile }) {
  return (
    <>
      <dl className="mt-4 grid grid-cols-[auto_1fr_auto] items-center gap-x-3 border-y-[1.5px] border-line py-2 text-[15px]">
        <ContactRow label="이메일" value={profile.email} href={`mailto:${profile.email}`} />
        {profile.phone ? <ContactRow label="전화" value={profile.phone} href={`tel:${profile.phone.replace(/[^\d+]/g, '')}`} /> : null}
        {profile.link && /^https:\/\//i.test(profile.link) ? (
          <ContactRow label="링크" value={profile.link} href={profile.link} external />
        ) : null}
      </dl>
      <ProfileText title="한 줄 소개">{profile.bio}</ProfileText>
      <ProfileText title="회사·제품 소개">{profile.promo}</ProfileText>
      <ProfileText title="협업 역량">{profile.offer}</ProfileText>
    </>
  );
}

/** 복사 알림의 목적어(조사 포함). */
const copiedObject: Record<string, string> = { 이메일: '이메일을', 전화: '전화번호를', 링크: '링크를' };

function ContactRow({ label, value, href, external = false }: { label: string; value: string; href: string; external?: boolean }) {
  const toast = useToast();
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      toast(`${copiedObject[label] ?? label} 복사했습니다`);
    } catch {
      toast('복사하지 못했습니다. 길게 눌러 직접 복사해 주세요');
    }
  }
  return (
    <>
      <dt className="font-semibold text-mute">{label}</dt>
      <dd className="truncate">
        <a href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className="text-ink">
          {value}
        </a>
      </dd>
      <dd>
        <IconButton onClick={() => void copy()} aria-label={`${label} 복사`}>
          복사
        </IconButton>
      </dd>
    </>
  );
}

function ProfileText({ title, children }: { title: string; children: ReactNode }) {
  if (!children) return null;
  return (
    <section className="mt-4">
      <h4 className="text-[14px] font-bold text-mute">{title}</h4>
      <p className="mt-1 whitespace-pre-line">{children}</p>
    </section>
  );
}
