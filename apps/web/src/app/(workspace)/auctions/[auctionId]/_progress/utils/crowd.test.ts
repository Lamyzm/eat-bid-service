import { expect, test } from 'bun:test';

import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

import { crowdGuess } from './crowd';

const rounds = (...counts: readonly number[]) =>
  counts.map((bidderCount) => ({ bidderCount })) as unknown as readonly Round[];

test('명단을 못 본 공고는 0곳이 참여한 것으로 세지 않는다', () => {
  expect(crowdGuess(rounds(0, 20, 30, 0))).toEqual({ middle: 25, least: 20, most: 30, notices: 2 });
  expect(crowdGuess(rounds(0, 0))).toBeNull();
});
