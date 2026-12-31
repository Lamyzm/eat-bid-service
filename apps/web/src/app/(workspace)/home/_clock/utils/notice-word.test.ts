import { describe, expect, test } from 'bun:test';

import { kst } from '@/app/(workspace)/home/__fixtures__/notices';
import { noticeFact } from './notice-word';

const TODAY = '2026-11-23';

describe('품목 옆에 적는 사실', () => {
  const notice = { isOpen: true, baseAmount: '6030000', opensAt: kst(13) };

  test('아직 넣을 수 있는 공고는 기초금액이다', () => {
    expect(noticeFact(notice, TODAY)).toEqual({ label: '기초금액', text: '6,030,000원' });
    expect(noticeFact({ ...notice, baseAmount: null }, TODAY)).toBeNull();
  });

  test('마감한 공고는 개찰 시각이고, 오늘이 아니면 날을 붙인다', () => {
    const closed = { ...notice, isOpen: false };
    expect(noticeFact(closed, TODAY)).toEqual({ label: null, text: '13:00 개찰' });
    expect(noticeFact(closed, '2026-11-22')?.text).toBe('내일 13:00 개찰');
    expect(noticeFact({ ...closed, opensAt: null }, TODAY)).toBeNull();
  });
});
