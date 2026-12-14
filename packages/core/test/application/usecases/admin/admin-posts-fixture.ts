import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeAdminMember, makeApprovedMember, makeMember } from '../../../support/fixtures';
import { makeCoupAchievement, makeCoupOpportunity, makeNewsPost } from '../../../support/news-coup';
import { makeActivityPhoto } from '../../../support/photos';

export const admin = { role: 'admin', memberId: 'member-3' } as const;
export const approved = { role: 'approved', memberId: 'member-2' } as const;

export const at = (day: number) => new Date(`2026-03-${String(day).padStart(2, '0')}T00:00:00.000Z`);

/** 소식 1건, Co-up 기회·성과 각 1건, 활동사진 1장. 작성자는 승인 동문 member-1 */
export async function seededPosts() {
  const deps = createInMemoryDependencies({
    members: [makeApprovedMember(1), makeApprovedMember(2), makeAdminMember(3), makeMember(4)],
    now: at(20),
  });
  await deps.news.save(makeNewsPost(1, { createdAt: at(1) }));
  await deps.coups.save(makeCoupOpportunity(1, { createdAt: at(2) }));
  await deps.coups.save(makeCoupAchievement(2, { createdAt: at(3) }));
  await deps.photos.save(makeActivityPhoto(1, { createdAt: at(4) }));
  return deps;
}
