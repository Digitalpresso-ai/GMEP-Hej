import { useState } from 'react';
import { Page, PageHeader } from '../../components/layout';
import { PressedGroup } from '../../components/pressed-group';
import { AccessGate } from '../../shell/access-gate';
import { AdminPanel } from './admin-panel';
import { CohortsPanel } from './cohorts-panel';
import { DuesPaymentsPanel } from './dues-payments-panel';
import { DuesSettingsPanel } from './dues-settings-panel';
import { MembersCsvButton } from './members-csv-button';
import { PostsPanel } from './posts-panel';

type AdminTab = 'applications' | 'duesPayments' | 'cohorts' | 'duesSettings' | 'posts';

const tabs: readonly { value: AdminTab; label: string }[] = [
  { value: 'applications', label: '가입 승인' },
  { value: 'duesPayments', label: '회비 납부' },
  { value: 'cohorts', label: '기수 목록' },
  { value: 'duesSettings', label: '회비 안내' },
  { value: 'posts', label: '게시물 관리' },
];

/** 고른 탭만 그려서, 탭을 열 때 그 탭의 목록만 요청한다. */
function AdminTabs() {
  const [tab, setTab] = useState<AdminTab>('applications');
  return (
    <>
      <div className="mb-3 flex justify-end">
        <MembersCsvButton />
      </div>
      <PressedGroup label="관리 메뉴" variant="segmented" options={tabs} value={tab} onChange={setTab} className="mb-[22px] flex-wrap" />
      {tab === 'applications' ? <AdminPanel /> : null}
      {tab === 'duesPayments' ? <DuesPaymentsPanel /> : null}
      {tab === 'cohorts' ? <CohortsPanel /> : null}
      {tab === 'duesSettings' ? <DuesSettingsPanel /> : null}
      {tab === 'posts' ? <PostsPanel /> : null}
    </>
  );
}

export function AdminView() {
  return (
    <Page>
      <PageHeader
        title="관리"
        description="회원가입 신청을 승인하거나 반려하고, 승인된 동문을 관리합니다. 관리자 권한이 있는 운영진에게만 보입니다."
      />
      <AccessGate area="admin">
        <AdminTabs />
      </AccessGate>
    </Page>
  );
}
