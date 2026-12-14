import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HomeView } from '../../src/views/home/home-view';
import { json, stubFetch } from '../fetch-mock';
import { PROFILE } from '../fixtures';
import { ME, renderWithSession } from '../support';
import { HOME } from './news-coup-fixtures';

function stubServer(summary: unknown = HOME, status = 200) {
  return stubFetch((url) => {
    if (url === '/api/home') return json(status, summary);
    if (url.startsWith('/api/members/')) return json(200, { ...PROFILE, id: 'm-new', name: '회원3' });
    return json(404, { code: 'not_found', message: '찾을 수 없습니다.' });
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('HomeView', () => {
  it('비로그인에게 소개 문구와 회원가입·로그인 버튼만 보여 주고 요약을 요청하지 않는다', async () => {
    const { fn } = stubServer();
    renderWithSession(<HomeView />, ME.anon);
    expect(await screen.findByRole('link', { name: '로그인' })).toBeTruthy();
    expect(screen.getByRole('link', { name: '회원가입' }).getAttribute('href')).toBe('/join');
    expect(screen.getByRole('link', { name: '로그인' }).getAttribute('href')).toBe('/login');
    expect(screen.getByText(/회원가입 후 운영진 승인을 거쳐 이용할 수 있습니다/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: '동문 찾기' })).toBeNull();
    expect(screen.queryByText('최근 동문 소식')).toBeNull();
    expect(fn).not.toHaveBeenCalled();
  });

  it('승인 대기자에게 승인 대기 안내만 보여 준다', async () => {
    const { fn } = stubServer();
    renderWithSession(<HomeView />, ME.pending);
    expect(await screen.findByRole('heading', { level: 2, name: '가입 승인을 기다리고 있습니다' })).toBeTruthy();
    expect(screen.getByRole('link', { name: '승인 대기 중' }).getAttribute('href')).toBe('/join');
    expect(screen.queryByText(/명함, 성과, 활동 기록/)).toBeNull();
    expect(screen.queryByRole('link', { name: '동문 찾기' })).toBeNull();
    expect(fn).not.toHaveBeenCalled();
  });

  it('반려된 회원에게 다시 신청 안내를 보여 준다', async () => {
    stubServer();
    renderWithSession(<HomeView />, ME.rejected);
    expect(await screen.findByRole('heading', { level: 2, name: '가입 신청이 반려되었습니다' })).toBeTruthy();
    expect(screen.getByRole('link', { name: '신청 내용 수정' })).toBeTruthy();
  });

  it('승인 동문에게 가입 상태 버튼, 숫자 4개, 최근 소식, 모집 중 Co-up, 새 동문, 활동사진을 보여 준다', async () => {
    stubServer();
    renderWithSession(<HomeView />, ME.approved);
    expect(await screen.findByRole('link', { name: '동문 찾기' })).toBeTruthy();
    expect(screen.getByRole('link', { name: '내 정보 수정' })).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();

    const stats = await screen.findByRole('navigation', { name: '동문회 숫자' });
    await within(stats).findByText('3');
    expect(within(stats).getByRole('link', { name: /투자유치/ }).getAttribute('href')).toBe('/news?kind=investment');
    expect(within(stats).getByRole('link', { name: /Co-up 모집·성과/ }).textContent).toContain('4건');

    expect(screen.getByText('지금까지 3명의 동문이 함께하고 있습니다. 얼굴을 누르면 프로필이 열립니다.')).toBeTruthy();
    expect(screen.getByRole('heading', { name: HOME.recentNews[0]!.title })).toBeTruthy();
    expect(screen.getByRole('heading', { name: HOME.openOpportunities[0]!.title })).toBeTruthy();
    expect(screen.getByText('오늘 마감')).toBeTruthy();
    expect(screen.getByText('테스트회사3 · Hej 1기 (2026)')).toBeTruthy();
    expect(screen.getByRole('link', { name: '테스트 송년회' }).getAttribute('href')).toBe('/photos');

    await userEvent.click(screen.getByRole('button', { name: '회원3 프로필' }));
    expect(await screen.findByRole('dialog', { name: '회원3' })).toBeTruthy();
  });

  it('승인 동문 홈의 얼굴은 동작 줄이기를 켜지 않은 경우에만 bob 애니메이션으로 움직이고, 자리마다 0.7초씩 어긋나게 시작한다', async () => {
    stubServer();
    renderWithSession(<HomeView />, ME.approved);
    const face = await screen.findByRole('button', { name: '회원3 프로필' });
    const faces = [...face.parentElement!.children] as HTMLElement[];
    expect(faces.length).toBeGreaterThan(1);
    for (const element of faces) expect(element.className.split(' ')).toContain('motion-safe:animate-bob');
    expect(faces.slice(0, 3).map((element) => element.style.animationDelay)).toEqual(['0s', '-0.7s', '-1.4s']);
  });

  it('비어 있으면 안내 문구를, 불러오지 못하면 알림을 보여 준다', async () => {
    stubServer({ counts: { members: 0, press: 0, investment: 0, coup: 0 }, recentNews: [], openOpportunities: [], recentMembers: [], recentPhotos: [] });
    renderWithSession(<HomeView />, ME.admin);
    expect(await screen.findByText(/아직 등록된 소식이 없습니다/)).toBeTruthy();
    expect(screen.getByText('모집 중인 Co-up이 없습니다.')).toBeTruthy();
    expect(screen.getByText('아직 올라온 사진이 없습니다.')).toBeTruthy();
    expect(screen.getByText(/가입하면 첫 번째 얼굴로/)).toBeTruthy();
    vi.unstubAllGlobals();

    stubServer({ code: 'internal', message: 'x' }, 500);
    renderWithSession(<HomeView />, ME.approved);
    expect(await screen.findByText('저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')).toBeTruthy();
  });
});
