import { describe, expect, test } from 'bun:test';

import { notice } from '@/app/(workspace)/work/__fixtures__/notices';
import type { OfferState } from '@/entities/own-value/utils/own-value';
import { firstNotice } from './first-notice';
import type { NoticeOwn, OwnLine } from '@/app/(workspace)/work/_utils/notice-own';

const VALUE: OfferState = { kind: 'value', value: { percent: '90.012%', won: '1000' } };
const LOCKED: OfferState = { kind: 'locked' };
const LATER: OfferState = { kind: 'not-computed' };
const NONE: OfferState = { kind: 'none', byFloorRate: true };
const ENTERED = { percent: '90.100%', won: '1001' };

const line = (offer: OfferState, entered: OwnLine['own']['entered'] = null): OwnLine => ({
  businessId: '1',
  name: '예시푸드',
  own: { entered, offer }
});
const ready = (...lines: readonly OwnLine[]): NoticeOwn => ({ kind: 'ready', lines });
const WAITING: NoticeOwn = { kind: 'waiting' };
const ownOf =
  (rows: Readonly<Record<string, NoticeOwn>>) =>
  (id: string): NoticeOwn =>
    rows[id] ?? { kind: 'gone' };

const idOf = (picked: ReturnType<typeof firstNotice>) =>
  picked === null || picked === 'waiting' ? picked : picked.auctionAttemptId;

const NOTICES = [notice('1'), notice('2'), notice('3')];

describe('카드에 먼저 세울 공고(first-notice)', () => {
  test('값이 없거나 계산 전인 공고를 지나 값이 있는 첫 공고를 고른다', () => {
    const rows = ownOf({
      '1': ready(line(NONE)),
      '2': ready(line(LATER)),
      '3': ready(line(VALUE))
    });
    expect(idOf(firstNotice(NOTICES, rows))).toBe('3');
  });

  test('모든 사업장이 이미 넣은 공고는 지나고, 한 곳이라도 남았으면 고른다', () => {
    const rows = ownOf({
      '1': ready(line(VALUE, ENTERED), line(VALUE, ENTERED)),
      '2': ready(line(VALUE, ENTERED), line(VALUE))
    });
    expect(idOf(firstNotice(NOTICES, rows))).toBe('2');
  });

  test('이용권이 없으면 가려진 값이 있는 첫 공고를 고른다', () => {
    const rows = ownOf({ '1': ready(line(NONE)), '2': ready(line(LOCKED)) });
    expect(idOf(firstNotice(NOTICES, rows))).toBe('2');
  });

  test('값이 있는 공고가 하나도 없으면 목록의 첫 공고를 고른다', () => {
    expect(idOf(firstNotice(NOTICES, ownOf({ '1': ready(line(NONE)) })))).toBe('1');
    expect(firstNotice([], ownOf({}))).toBeNull();
  });

  test('값의 답이 오기 전에는 고르지 않아 카드가 나중에 바뀌지 않는다', () => {
    expect(firstNotice(NOTICES, () => WAITING)).toBe('waiting');
    expect(firstNotice(NOTICES, ownOf({ '1': ready(line(NONE)), '2': WAITING }))).toBe('waiting');
  });

  test('이어 읽은 쪽은 보지 않아 보던 카드가 바뀌지 않는다', () => {
    const page = Array.from({ length: 101 }, (_, index) => notice(String(index + 1)));
    const rows = (id: string) => (id === '101' ? WAITING : ready(line(LATER)));
    expect(idOf(firstNotice(page, rows))).toBe('1');
  });
});
