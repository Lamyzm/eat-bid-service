import { expect, test } from 'bun:test';

import { shortSchoolName } from './school-name';

test('학교 종류를 줄이고 아홉 자를 넘으면 자른다', () => {
  expect(
    ['가온중학교', '누리여자고등학교', '다솜초등학교', '라온제나하늘빛유치원'].map(shortSchoolName)
  ).toEqual(['가온중', '누리여고', '다솜초', '라온제나하늘빛유치…']);
});
