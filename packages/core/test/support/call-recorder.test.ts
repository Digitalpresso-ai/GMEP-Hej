import { describe, expect, it } from 'vitest';
import { recordCalls } from './call-recorder';
import { createInMemoryDependencies } from './dependencies';
import { makeMember } from './fixtures';

describe('recordCalls', () => {
  it('저장소·포트 호출을 순서대로 기록하고 config는 그대로 둔다', async () => {
    const source = createInMemoryDependencies({ members: [makeMember(1)] });
    const { deps, calls } = recordCalls(source);
    expect(await deps.members.findById('member-1')).toMatchObject({ id: 'member-1' });
    deps.clock.now();
    expect(deps.config).toBe(source.config);
    expect(calls).toEqual(['members.findById', 'clock.now']);
  });

  it('unitOfWork.run 안의 저장소 호출도 기록한다', async () => {
    const { deps, calls } = recordCalls(createInMemoryDependencies());
    await deps.unitOfWork.run(async (repos) => repos.members.countAdmins());
    expect(calls).toEqual(['unitOfWork.run', 'unitOfWork.members.countAdmins']);
  });
});
