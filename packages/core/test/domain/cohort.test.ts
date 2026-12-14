import { describe, expect, it } from 'vitest';
import { compareCohorts } from '../../src/domain/cohort';

describe('compareCohorts', () => {
  it('sortOrder 오름차순, 같으면 id 오름차순', () => {
    const sorted = [
      { id: 'b', label: 'B', sortOrder: 2 },
      { id: 'c', label: 'C', sortOrder: 1 },
      { id: 'a', label: 'A', sortOrder: 2 },
    ].sort(compareCohorts);
    expect(sorted.map((c) => c.id)).toEqual(['c', 'a', 'b']);
  });
});
