import { describe, expect, test } from 'bun:test';

import { buildFirmBrowseRoute, buildFirmReviewRoute } from './admin';

describe('운영자 업체 주소', () => {
  test('넣을 공고와 성적 화면 모두 업체를 내부 숫자 ID 하나로 고른다', () => {
    expect(buildFirmBrowseRoute('990003')).toBe('/work?firm=990003');
    expect(buildFirmReviewRoute('990003')).toBe('/review?firm=990003');
  });
});
