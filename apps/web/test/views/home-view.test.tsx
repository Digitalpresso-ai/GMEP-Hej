import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HomeView } from '../../src/views/home/home-view';
import { ME, renderWithSession } from '../support';

describe('HomeView', () => {
  it('비로그인에게 소개 문구와 회원가입·로그인 버튼만 보여 준다', async () => {
    renderWithSession(<HomeView />, ME.anon);
    expect(await screen.findByRole('link', { name: '로그인' })).toBeTruthy();
    expect(screen.getByRole('link', { name: '회원가입' }).getAttribute('href')).toBe('/join');
    expect(screen.getByRole('link', { name: '로그인' }).getAttribute('href')).toBe('/login');
    expect(screen.getByText(/회원가입 후 운영진 승인을 거쳐 이용할 수 있습니다/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: '동문 찾기' })).toBeNull();
  });

  it('승인 대기자에게 승인 대기 안내만 보여 준다', async () => {
    renderWithSession(<HomeView />, ME.pending);
    expect(await screen.findByRole('heading', { level: 2, name: '가입 승인을 기다리고 있습니다' })).toBeTruthy();
    expect(screen.getByRole('link', { name: '승인 대기 중' }).getAttribute('href')).toBe('/join');
    expect(screen.queryByText(/명함, 성과, 활동 기록/)).toBeNull();
    expect(screen.queryByRole('link', { name: '동문 찾기' })).toBeNull();
  });

  it('반려된 회원에게 다시 신청 안내를 보여 준다', async () => {
    renderWithSession(<HomeView />, ME.rejected);
    expect(await screen.findByRole('heading', { level: 2, name: '가입 신청이 반려되었습니다' })).toBeTruthy();
    expect(screen.getByRole('link', { name: '신청 내용 수정' })).toBeTruthy();
  });

  it('승인 동문에게 가입 상태 버튼과 동문 찾기를 보여 준다', async () => {
    renderWithSession(<HomeView />, ME.approved);
    expect(await screen.findByRole('link', { name: '동문 찾기' })).toBeTruthy();
    expect(screen.getByRole('link', { name: '내 정보 수정' })).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
  });
});
