import { describe, expect, test } from 'bun:test';

import { buildFirmBrowseRoute, buildFirmReviewRoute, buildFirmRoute } from './admin';

describe('운영자 업체 주소', () => {
  test('넣을 공고 둘러보기는 업체를 내부 숫자 ID 하나로 고른다', () => {
    expect(buildFirmBrowseRoute('990003')).toBe('/work?firm=990003');
  });

  test('업체 성적 화면은 업체 한 곳 운영 화면 아래이고 주소 경로에 내부 숫자 ID만 둔다', () => {
    expect(buildFirmReviewRoute('990003')).toBe('/admin/firms/990003/review');
  });

  test('업체 한 곳 운영 화면은 주소 경로에 내부 숫자 ID만 둔다', () => {
    expect(buildFirmRoute('990003')).toBe('/admin/firms/990003');
  });
});
