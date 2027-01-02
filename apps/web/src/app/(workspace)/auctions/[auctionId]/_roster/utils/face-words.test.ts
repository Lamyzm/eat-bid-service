import { describe, expect, test } from 'bun:test';

import { rateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { RosterRow } from '@/app/(workspace)/auctions/[auctionId]/_utils/roster';

import { faceWords } from './face-words';

const rowOf = (party: string, rate: string, rest: Partial<RosterRow>): RosterRow => ({
  key: party,
  party,
  name: party,
  rate: rateOf(rate),
  amount: null,
  place: null,
  low: false,
  won: false,
  businessId: party === '우리' ? '1' : null,
  ...rest
});
const FLOOR = { rate: rateOf('88.0'), amount: '7568000.00' };
const wordsOf = (...rows: readonly RosterRow[]) =>
  faceWords({ rows, standingId: '1', floor: FLOOR, absent: false, received: null });

describe('결과가 나온 공고의 첫 자리', () => {
  test('1등이 철회해 낙찰 업체보다 낮게 넣었으면 등수와 함께 낮은 값이라 말한다', () => {
    const words = wordsOf(
      rowOf('우리', '88.2', { place: 1 }),
      rowOf('나래', '88.4', { place: 2, won: true })
    );
    expect(words.number).toEqual({ kind: 'place', place: 1 });
    expect(words.lines[0]).toBe('낙찰값보다 0.200%p 낮은 값');
  });

  test('낙찰한 사업장은 등수 대신 낙찰이라 하고 바로 위 업체와 견준다', () => {
    const first = rowOf('나래', '88.2', { place: 1 });
    const mine = rowOf('우리', '88.4', { place: 2, won: true, amount: '7602400.00' });
    const words = wordsOf(first, mine, rowOf('다온', '88.5', { place: 3 }));
    expect(words.number).toEqual({ kind: 'word', text: '낙찰' });
    expect(words.lines).toEqual(['낙찰 금액 7,602,400원', '3등보다 0.100%p 낮은 값']);
    expect(wordsOf(first, { ...mine, amount: null }).lines).toEqual(['낙찰 88.400%']);
  });

  test('하한미달은 하한과의 차이를 비율과 금액으로 말하고, 하한을 모르면 하한미달이라 하지 않는다', () => {
    expect(wordsOf(rowOf('우리', '87.9', { low: true, amount: '7559400' }))).toEqual({
      number: { kind: 'word', text: '하한미달' },
      lines: ['하한보다 0.100%p 낮은 값', '8,600원 차이']
    });
    expect(wordsOf(rowOf('우리', '88.2', {})).number).toEqual({ kind: 'word', text: '등수 모름' });
  });

  test('하한에 몇 원 모자라면 적힌 두 %의 차이만 말하고 금액 차이를 지어내지 않는다', () => {
    const linesOf = (rate: string) => {
      const words = wordsOf(rowOf('우리', rate, { low: true, amount: '7567997' }));
      expect(words.number).toEqual({ kind: 'word', text: '하한미달' });
      return words.lines;
    };
    // %가 하한과 같아져도 하한미달 아래에 같은 값이라고 적지 않는다.
    expect(linesOf('88.0000')).toEqual(['하한과 차이 0.001%p 미만']);
    // 명단에는 87.999%로 적힌다.
    for (const rate of ['87.9999', '87.9996'])
      expect(linesOf(rate)).toEqual(['하한보다 0.001%p 낮은 값']);
    expect(linesOf('87.9990')).toEqual(['하한보다 0.001%p 낮은 값', '3원 차이']);
  });

  test('낙찰값과 넷째 자리에서 갈리면 0.000%p 높다고 하지 않고 금액 차이는 그대로 말한다', () => {
    const won = rowOf('나래', '88.4000', { place: 1, won: true, amount: '7602400' });
    const mine = rowOf('우리', '88.4004', { place: 2, amount: '7602434' });
    expect(wordsOf(won, mine).lines).toEqual(['낙찰값과 차이 0.001%p 미만', '34원 차이']);
    expect(wordsOf(won, { ...mine, rate: won.rate }).lines[0]).toBe('낙찰값과 같은 값');
  });

  test('낙찰 업체와의 금액 차이는 명단의 두 금액을 원 단위까지 뺀 값이다', () => {
    const won = rowOf('나래', '88.4', { place: 1, won: true, amount: '7602420' });
    const mine = rowOf('우리', '88.6', { place: 2, amount: '7604135' });
    expect(wordsOf(won, mine).lines[1]).toBe('1,715원 차이');
    expect(wordsOf(won, { ...mine, amount: '7602420' }).lines).toHaveLength(1);
  });

  test('넣지 않은 것과 결과를 모르는 것을 나눈다', () => {
    const won = rowOf('나래', '88.4', { place: 1, won: true });
    const other = (absent: boolean) =>
      faceWords({ rows: [won], standingId: '1', floor: FLOOR, absent, received: null });
    expect(other(true)).toEqual({
      number: { kind: 'word', text: '안 넣음' },
      lines: ['낙찰 88.400%']
    });
    expect(other(false).number).toEqual({ kind: 'word', text: '결과 모름' });
  });

  test('넣지 않은 사업장이 받은 추천은 낙찰이었을 값인지, 낙찰보다 높았는지, 하한미달이었을 값인지 말한다', () => {
    const won = rowOf('나래', '88.4', { place: 1, won: true });
    const linesOf = (rate: string, rows: readonly RosterRow[] = [won]) =>
      faceWords({
        rows,
        standingId: '1',
        floor: FLOOR,
        absent: true,
        received: rateOf(rate)
      }).lines;
    expect(linesOf('88.5')).toEqual(['낙찰 88.400%', '추천 88.500%', '낙찰값보다 0.100%p 높은 값']);
    expect(linesOf('88.3')[2]).toBe('넣었으면 낙찰인 값');
    expect(linesOf('88.0')[2]).toBe('넣었으면 낙찰인 값');
    expect(linesOf('88.4')[2]).toBe('낙찰값과 같은 값');
    expect(linesOf('87.9')[2]).toBe('하한보다 0.100%p 낮은 값');
    expect(linesOf('88.5', [])).toEqual(['추천 88.500%']);
  });

  test('추천과 낙찰의 차이는 넷째 자리를 버리고 적은 두 값의 차이다', () => {
    const linesOf = (rate: string, floor: string | null = '88.0', won = '88.4') =>
      faceWords({
        rows: [rowOf('나래', won, { place: 1, won: true })],
        standingId: '1',
        floor: floor === null ? null : { ...FLOOR, rate: rateOf(floor) },
        absent: true,
        received: rateOf(rate)
      }).lines.slice(1);
    expect(linesOf('88.5006')).toEqual(['추천 88.500%', '낙찰값보다 0.100%p 높은 값']);
    expect(linesOf('88.4006')).toEqual(['추천 88.400%', '낙찰값과 차이 0.001%p 미만']);
    // 둘 다 88.400%로 적힌다. 더 높은 추천을 낙찰값과 같다고 하지 않는다.
    expect(linesOf('88.4009', '88.0', '88.4007')).toEqual([
      '추천 88.400%',
      '낙찰값과 차이 0.001%p 미만'
    ]);
    expect(linesOf('87.9996')).toEqual(['추천 87.999%', '하한보다 0.001%p 낮은 값']);
    expect(linesOf('88.0242', '88.0244')).toEqual(['추천 88.024%', '하한과 차이 0.001%p 미만']);
    // 하한을 모르면 낙찰보다 낮은 추천이 낙찰이었을 값인지 하한미달이었을 값인지 말하지 않는다.
    expect(linesOf('88.3', null)).toEqual(['추천 88.300%']);
  });
});
