import { describe, expect, it } from 'vitest';
import {
  toAnonymousMemberMarkers,
  toMemberCard,
  toMemberProfile,
  toOwnApplication,
} from '../../src/domain/member-views';
import { makeApprovedMember, makeMember, makeMinimalMember } from '../support/fixtures';

const contactFields = ['email', 'phone', 'link'];

describe('toMemberCard', () => {
  it('카드 필드만 담고 연락처가 없다', () => {
    const card = toMemberCard(makeApprovedMember(1));
    expect(Object.keys(card).sort()).toEqual(
      ['id', 'name', 'cohortId', 'company', 'title', 'field', 'city', 'offer', 'photoPath'].sort(),
    );
    for (const field of contactFields) expect(card).not.toHaveProperty(field);
    expect(card).not.toHaveProperty('status');
    expect(card).not.toHaveProperty('isAdmin');
  });

  it('값이 없는 선택 항목은 속성을 넣지 않는다', () => {
    const card = toMemberCard(makeMinimalMember(2, { status: 'approved' }));
    expect(card).toEqual({ id: 'member-2', name: '회원2', cohortId: 'cohort-1', photoPath: null });
  });
});

describe('toMemberProfile', () => {
  it('카드 필드와 연락처·소개를 담는다', () => {
    const member = makeApprovedMember(1);
    const profile = toMemberProfile(member);
    expect(profile).toEqual({
      ...toMemberCard(member),
      email: member.email,
      phone: member.phone,
      link: member.link,
      bio: member.bio,
      promo: member.promo,
    });
    expect(profile).not.toHaveProperty('consentAt');
    expect(profile).not.toHaveProperty('approvedBy');
  });
});

describe('toOwnApplication', () => {
  it('본인 레코드 전체와 상태를 담은 복사본이다', () => {
    const member = makeMember(1, { status: 'rejected' });
    const application = toOwnApplication(member);
    expect(application).toEqual(member);
    expect(application).not.toBe(member);
    expect(application.status).toBe('rejected');
  });
});

describe('toAnonymousMemberMarkers', () => {
  it('순번만 담고 이름·사진·연락처가 없다', () => {
    const markers = toAnonymousMemberMarkers([makeApprovedMember(1), makeApprovedMember(2)]);
    expect(markers).toEqual([{ seq: 1 }, { seq: 2 }]);
    const text = JSON.stringify(markers);
    for (const value of ['회원1', '회원2', 'member1@example.test', 'members/', '010-']) {
      expect(text).not.toContain(value);
    }
  });
});
