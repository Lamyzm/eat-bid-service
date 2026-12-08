import { describe, expect, test } from 'bun:test';

import { buildSchoolRoute } from './school';

describe('학교 주소 만들기', () => {
  test('주소는 숫자 기관 ID이고 첫 사업장이면 사업장을 붙이지 않는다', () => {
    expect(buildSchoolRoute({ organizationId: '41' })).toBe('/organizations/41');
    expect(buildSchoolRoute({ organizationId: '41', firm: null })).toBe('/organizations/41');
    expect(buildSchoolRoute({ organizationId: '41', firm: '4' })).toBe('/organizations/41?firm=4');
  });
});
