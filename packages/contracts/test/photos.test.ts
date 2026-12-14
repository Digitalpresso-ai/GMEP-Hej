import { describe, expect, it } from 'vitest';
import { activityPhotoContentTypeSchema } from '../src/photos';

describe('activityPhotoContentTypeSchema', () => {
  it('jpeg·png·webp만 통과시킨다', () => {
    expect(activityPhotoContentTypeSchema.parse('image/webp')).toBe('image/webp');
    expect(activityPhotoContentTypeSchema.safeParse('image/gif').success).toBe(false);
  });
});
