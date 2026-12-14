import { describe, expect, it } from 'vitest';

describe('core 진입 파일', () => {
  it('domain과 application 진입 파일을 불러온다', async () => {
    await expect(import('../src/index')).resolves.toBeTypeOf('object');
  });
});
