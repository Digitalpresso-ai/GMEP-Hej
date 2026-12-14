import { Route, Routes } from 'react-router';
import { AppShell } from './shell/app-shell';
import { AdminView } from './views/admin/admin-view';
import { BylawsView } from './views/bylaws/bylaws-view';
import { CoupView } from './views/coup/coup-view';
import { DuesView } from './views/dues/dues-view';
import { HomeView } from './views/home/home-view';
import { JoinView } from './views/join/join-view';
import { LoginView } from './views/login/login-view';
import { MembersView } from './views/members/members-view';
import { NewsView } from './views/news/news-view';
import { NotFoundView } from './views/not-found/not-found-view';
import { PhotosView } from './views/photos/photos-view';
import { ResetPasswordView } from './views/reset-password/reset-password-view';

/** 경로 표. 모든 화면은 AppShell(머리 영역 + main) 안에 표시한다. */
export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<HomeView />} />
        <Route path="members" element={<MembersView />} />
        <Route path="news" element={<NewsView />} />
        <Route path="coup" element={<CoupView />} />
        <Route path="photos" element={<PhotosView />} />
        <Route path="bylaws" element={<BylawsView />} />
        <Route path="dues" element={<DuesView />} />
        <Route path="admin" element={<AdminView />} />
        <Route path="join" element={<JoinView />} />
        <Route path="login" element={<LoginView />} />
        <Route path="reset-password" element={<ResetPasswordView />} />
        <Route path="*" element={<NotFoundView />} />
      </Route>
    </Routes>
  );
}
