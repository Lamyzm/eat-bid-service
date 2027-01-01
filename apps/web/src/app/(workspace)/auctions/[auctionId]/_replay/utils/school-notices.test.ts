import { describe, expect, test } from 'bun:test';

import {
  roundOf,
  STANDING,
  valuesOf
} from '@/app/(workspace)/auctions/[auctionId]/__fixtures__/values';

import { schoolNote, schoolNotices, schoolTitle } from './school-notices';

const ROUNDS = ['1', '2', '3'].map((auctionId) => roundOf(auctionId, '2026-12-10T02:00:00Z'));

describe('이 학교 표에 세울 공고', () => {
  test('넣은 공고만 세우고, 추천의 낙찰은 서버가 센 것으로 센다', () => {
    const values = valuesOf([
      { auctionId: '1', replay: '88.451', won: true },
      { auctionId: '2', replay: '88.452' },
      { auctionId: '3', replay: null, national: '88.700' }
    ]);
    const notices = schoolNotices(ROUNDS, values, STANDING);
    expect(schoolTitle(notices, '육류')).toBe('이 학교에 넣은 육류 공고 2건');
    expect(schoolNote(notices, '예시푸드', true)).toBe(
      '최근 2년 동안 내 낙찰 0건, eatbid 값이었다면 1건. 색칠한 칸이 낙찰 자리예요'
    );
    expect(schoolNote(notices, '예시푸드', false)).toStartWith('이 공고 무렵 2년 동안 내 낙찰');
  });

  test('넣은 공고가 없으면 전국 값을 세우고 까닭을 말한다', () => {
    const values = valuesOf([{ auctionId: '3', replay: null, national: '88.700' }]);
    const notices = schoolNotices(ROUNDS, values, STANDING);
    expect(schoolTitle(notices, null)).toBe('이 학교 공고 1건');
    expect(schoolNote(notices, '예시유통', true)).toBe(
      '최근 2년 동안 예시유통이 넣은 공고가 없어 전국 값과 실제 낙찰을 비교해요'
    );
  });

  test('지난 낙찰이 없으면 건수를 말하지 않는다', () => {
    expect(schoolTitle(schoolNotices([], valuesOf([]), STANDING), '육류')).toBe(
      '이 학교 육류 공고'
    );
  });
});
