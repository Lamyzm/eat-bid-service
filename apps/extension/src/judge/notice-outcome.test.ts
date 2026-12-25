import { describe, expect, test } from 'bun:test';

import type { MyPanelNoticeV1Response } from '@eatbid/contracts/api/v1/me';

import { biddersText, resultBody, waitingBody } from './notice-outcome';

type Opened = Extract<MyPanelNoticeV1Response, { state: 'opened' }>;
type Waiting = Extract<MyPanelNoticeV1Response, { state: 'waiting' }>;

const rated = (rate: string, amount: string) => ({ rate: { value: rate, unit: 'percentage-points' as const }, amount: { amount, currency: 'KRW' as const } });
const MINE = rated('89.4191', '3541000.00');
const OURS = rated('88.4635', '3503135.00');
const WINNER = { name: '라마식품', value: rated('88.619', '3509313.00') };
const RUNNER_UP = { name: '마바식품', value: rated('88.640', '3510144.00') };

const opened = (over: Partial<Opened> = {}) => ({
  state: 'opened', outcome: 'awarded', floor: rated('88.300', '3496680.00'), bidderCount: 27, belowFloorCount: 4,
  own: { result: 'above-floor', value: MINE, place: 6, belowFloor: false }, winner: WINNER, runnerUp: RUNNER_UP,
  eatbid: { state: 'value', modelId: 'k2', value: OURS, basis: 'replay', verdict: 'won' },
  ...over,
}) as unknown as Opened;
const waiting = (over: Partial<Waiting> = {}) => ({
  state: 'waiting', rosterExpectedAt: null, bid: MINE, eatbid: { state: 'value', modelId: 'k2', value: OURS, basis: 'served-before-close' }, ...over,
}) as unknown as Waiting;

describe('명단 나오기 전', () => {
  test('넣은 공고는 내 값을 크게 두고 eatbid 값과의 차이를 말한다', () => {
    expect(waitingBody(waiting(), null)).toEqual({
      kind: 'mine', tag: '명단 나오기 전', percent: '89.419', won: '3,541,000',
      versus: { title: 'eatbid 값 88.463%', gap: '내 값이 0.956%p, 37,865원 높아요' },
    });
  });

  test('서버가 넣은 금액을 본 적이 없으면 지금 eaT 화면에서 읽은 금액을 쓴다', () => {
    expect(waitingBody(waiting({ bid: null }), { rate: '89.419', amount: '3541000' })).toMatchObject({ kind: 'mine', percent: '89.419' });
  });

  test('넣은 기록이 없으면 eatbid 값을 보이고, 이 계정에 보인 적 없는 값은 추천이라고 부른다', () => {
    expect(waitingBody(waiting({ bid: null }), null)).toEqual({ kind: 'closed', label: 'eatbid 값', percent: '88.463', won: '3,503,135' });
    const unseen = { state: 'value', modelId: 'k2', value: OURS, basis: 'at-close' } as const;
    expect(waitingBody(waiting({ bid: null, eatbid: unseen }), null)).toMatchObject({ label: 'eatbid 추천' });
    expect(waitingBody(waiting({ bid: null, eatbid: { state: 'none', reason: 'not-computed' } }), null)).toBeNull();
  });

  test('마감된 공고는 계산하지 못한 값도 기다리면 온다고 말하지 않는다', () => {
    const missing = { state: 'none', reason: 'not-computed' } as const;
    expect(waitingBody(waiting({ eatbid: missing }), null)).toMatchObject({ versus: { title: '이 공고는 값을 드리지 않아요', gap: null } });
    expect(resultBody(opened({ eatbid: missing })).track).toMatchObject({ title: '이 공고는 값을 드리지 않아요' });
  });
});

describe('개찰 결과', () => {
  test('우리 명단에 없어도 eaT가 투찰을 가진 공고는 안 넣었다고 말하지 않는다', () => {
    expect(resultBody(opened({ own: null }), { rate: '89.419', amount: '3541000' }))
      .toMatchObject({ tone: 'blue', tag: null, big: { text: '결과 모름', unit: null }, caption: '내 값 89.419%' });
    expect(resultBody(opened({ own: null }))).toMatchObject({ tone: 'grey', tag: { text: '안 넣음' } });
  });

  test('등수를 크게 두고 낙찰 업체와의 차이와 세 값의 자리를 낸다', () => {
    const body = resultBody(opened());
    expect(body).toMatchObject({ tone: 'blue', tag: null, big: { text: '6', unit: '등' }, caption: '라마식품보다 0.800%p 높았어요' });
    expect(body.track).toEqual({
      title: 'eatbid 추천이었다면 낙찰',
      floor: null,
      points: [
        { role: 'eatbid', name: 'eatbid 추천', suffix: null, percent: '88.463', at: 13, above: false },
        { role: 'winner', name: '라마식품', suffix: '낙찰', percent: '88.619', at: 25.08, above: true },
        { role: 'mine', name: '내 값', suffix: null, percent: '89.419', at: 87, above: false },
      ],
    });
  });

  test('낙찰받았으면 2등 업체와 견주고 내 값을 낙찰 업체로 한 번 더 찍지 않는다', () => {
    const body = resultBody(opened({ own: { result: 'won', value: WINNER.value, place: 1, belowFloor: false } }));
    expect(body).toMatchObject({ tag: { text: '낙찰', won: true }, big: { text: '1', unit: '등' }, caption: '마바식품보다 0.021%p 낮았어요' });
    expect(body.track?.points.map((point) => point.role)).toEqual(['eatbid', 'mine', 'runner-up']);
  });

  test('eatbid 추천이 하한미달이면 하한 자리를 함께 보인다', () => {
    const body = resultBody(opened({
      floor: rated('88.512', '3505076.00'),
      eatbid: { state: 'value', modelId: 'k2', value: OURS, basis: 'replay', verdict: 'below-floor' },
    }));
    expect(body.track).toMatchObject({ title: 'eatbid 추천이었다면 하한미달', floor: { percent: '88.512' } });
  });

  test('내 값이 하한미달이면 하한에서 얼마나 아래인지 말한다', () => {
    const own = { result: 'below-floor', value: rated('88.100', '3488760.00'), place: null, belowFloor: true } as const;
    expect(resultBody(opened({ own }))).toMatchObject({ big: { text: '하한미달', unit: null }, caption: '하한보다 0.200%p 아래' });
  });

  test('안 넣은 공고는 회색 판에 낙찰 업체와 그 값을 보인다', () => {
    expect(resultBody(opened({ own: null }))).toMatchObject({ tone: 'grey', tag: { text: '안 넣음' }, big: { text: '88.619', unit: '%' }, caption: '라마식품 낙찰' });
    expect(resultBody(opened({ own: null, outcome: 'failed', winner: null }))).toMatchObject({ big: { text: '유찰', unit: null } });
    expect(resultBody(opened({ own: null, outcome: 'undetermined', winner: null }))).toMatchObject({ big: { text: '결과 모름', unit: null } });
  });

  test('참여 업체 수에 하한미달 수를 붙이고 모르면 뺀다', () => {
    expect(biddersText(opened())).toBe('27곳, 하한미달 4곳');
    expect(biddersText(opened({ belowFloorCount: null }))).toBe('27곳');
  });
});
