import { describe, expect, test } from 'bun:test';

import { createLoader } from 'nuqs/server';

import { buildSchoolRoute } from '@/routing/school';

import { schoolSearchParsers } from './school-search';

describe('학교 화면 주소 읽기', () => {
  test('학교 주소 builder가 붙인 사업장을 그대로 되읽고, 없으면 비운다', () => {
    const load = createLoader(schoolSearchParsers);
    const read = (route: string) => load(new URL(route, 'http://localhost')).firm;
    expect(read(buildSchoolRoute({ organizationId: '41', firm: '4' }))).toBe('4');
    expect(read(buildSchoolRoute({ organizationId: '41' }))).toBeNull();
  });
});
