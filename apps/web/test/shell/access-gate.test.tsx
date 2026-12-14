import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AccessGate, type GatedArea } from '../../src/shell/access-gate';
import { ME, renderWithSession } from '../support';

function renderGate(area: GatedArea, key: keyof typeof ME) {
  return renderWithSession(
    <AccessGate area={area}>
      <p>비공개 내용</p>
    </AccessGate>,
    ME[key],
  );
}

describe('AccessGate', () => {
  it.each(['members', 'news', 'coup', 'photos', 'bylaws'] as const)('%s: 승인 동문과 관리자에게 내용을 보여 준다', async (area) => {
    const { unmount } = renderGate(area, 'approved');
    expect(await screen.findByText('비공개 내용')).toBeTruthy();
    unmount();
    renderGate(area, 'admin');
    expect(await screen.findByText('비공개 내용')).toBeTruthy();
  });

  it('dues: 관리자에게만 내용을 보여 주고 승인 동문에게는 안내한다', async () => {
    const { unmount } = renderGate('dues', 'approved');
    expect(await screen.findByRole('heading', { name: '회비 안내는 관리자에게만 열립니다' })).toBeTruthy();
    expect(screen.queryByText('비공개 내용')).toBeNull();
    unmount();
    renderGate('dues', 'admin');
    expect(await screen.findByText('비공개 내용')).toBeTruthy();
  });

  it('비로그인에게 회원가입·로그인 안내를 보여 준다', async () => {
    renderGate('members', 'anon');
    expect(await screen.findByRole('heading', { name: '동문 명부는 승인된 동문에게만 열립니다' })).toBeTruthy();
    expect(screen.getByRole('link', { name: '회원가입' }).getAttribute('href')).toBe('/join');
    expect(screen.getByRole('link', { name: '로그인' }).getAttribute('href')).toBe('/login');
    expect(screen.queryByText('비공개 내용')).toBeNull();
  });

  it('승인 대기에게 시안의 대기 안내를 보여 준다', async () => {
    renderGate('members', 'pending');
    expect(await screen.findByRole('heading', { name: '가입 승인을 기다리고 있습니다' })).toBeTruthy();
    expect(
      screen.getByText('운영진이 승인하면 동문 명부와 연락처를 볼 수 있습니다. 신청 내용은 언제든 고칠 수 있습니다.'),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: '신청 내용 수정' }).getAttribute('href')).toBe('/join');
    expect(screen.queryByText('비공개 내용')).toBeNull();
  });

  it.each([
    ['news', '동문 소식은 승인된 동문에게만 열립니다'],
    ['coup', 'Co-up은 승인된 동문에게만 열립니다'],
    ['bylaws', '정관은 승인된 동문에게만 열립니다'],
  ] as const)('%s: 비로그인과 승인 대기에게 내용 대신 안내를 보여 준다', async (area, anonTitle) => {
    const { unmount } = renderGate(area, 'anon');
    expect(await screen.findByRole('heading', { name: anonTitle })).toBeTruthy();
    expect(screen.queryByText('비공개 내용')).toBeNull();
    unmount();
    renderGate(area, 'pending');
    expect(await screen.findByRole('heading', { name: '가입 승인을 기다리고 있습니다' })).toBeTruthy();
    expect(screen.queryByText('비공개 내용')).toBeNull();
  });

  it('반려된 회원에게 다시 신청 안내를 보여 준다', async () => {
    renderGate('photos', 'rejected');
    expect(await screen.findByRole('heading', { name: '가입 신청이 반려되었습니다' })).toBeTruthy();
    expect(screen.queryByText('비공개 내용')).toBeNull();
  });

  it.each(['anon', 'pending', 'approved'] as const)('관리 화면은 %s에게 관리자 안내를 보여 준다', async (key) => {
    renderGate('admin', key);
    expect(await screen.findByRole('heading', { name: '관리 화면은 관리자에게만 열립니다' })).toBeTruthy();
    expect(screen.queryByText('비공개 내용')).toBeNull();
  });

  it('관리자에게 관리 화면 내용을 보여 준다', async () => {
    renderGate('admin', 'admin');
    expect(await screen.findByText('비공개 내용')).toBeTruthy();
  });

  it('조회 중에는 확인 중 문구를 보여 준다', () => {
    renderGate('dues', 'admin');
    expect(screen.getByText('로그인 정보를 확인하는 중…')).toBeTruthy();
  });
});
