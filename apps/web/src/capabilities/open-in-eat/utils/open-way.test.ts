import { describe, expect, test } from 'bun:test';

import { openWayOf, type OpenWayFacts } from './open-way';

const facts: OpenWayFacts = {
  notice: { externalBidId: '900000000001', displayBidNo: 'E261225-000001-0', school: '가온중학교' },
  browser: 'chromium',
  extension: 'none',
  connectedBefore: false,
  inStore: true
};
const way = (over: Partial<OpenWayFacts> = {}) => openWayOf({ ...facts, ...over });

describe('eaT에서 열기를 누르면 할 일(#1438 상태 표)', () => {
  test('확장이 있으면 그 공고를 연다', () => {
    expect(way({ extension: 'ready' })).toEqual({ kind: 'notice', noticeId: '900000000001' });
  });

  test('PC 크롬인데 확장이 없고 연결한 적도 없으면 확장을 추가하게 한다', () => {
    expect(way()).toEqual({ kind: 'install' });
  });

  test('연결한 적이 있거나 확장이 옛 버전이면 eaT 첫 화면을 연다', () => {
    expect(way({ connectedBefore: true })).toEqual({ kind: 'front' });
    expect(way({ extension: 'old' })).toEqual({ kind: 'front' });
  });

  test('휴대폰과 다른 브라우저에서는 공고번호를 복사한다', () => {
    const number = { kind: 'number', bidNo: 'E261225-000001-0' } as const;
    expect(way({ browser: 'not-pc' })).toEqual(number);
    expect(way({ browser: 'other-desktop' })).toEqual(number);
  });

  test('아직 모르는 동안에는 확장이 없다고 하지 않는다', () => {
    expect(way({ extension: 'asking' })).toEqual({ kind: 'front' });
    expect(way({ connectedBefore: null })).toEqual({ kind: 'front' });
    expect(way({ browser: 'unknown', extension: 'asking' })).toEqual({ kind: 'front' });
  });

  test('스토어에서 받을 수 없으면 추가하라고 하지 않는다', () => {
    expect(way({ inStore: false })).toEqual({ kind: 'front' });
  });

  test('eaT 공고 id가 없거나 숫자가 아니면 확장이 있어도 첫 화면을 연다', () => {
    for (const externalBidId of [null, '', 'abc', '12-34'])
      expect(way({ extension: 'ready', notice: { ...facts.notice, externalBidId } })).toEqual({
        kind: 'front'
      });
  });

  test('복사할 공고번호가 없으면 어느 브라우저든 첫 화면을 연다', () => {
    const notice = { ...facts.notice, displayBidNo: null };
    expect(way({ browser: 'not-pc', notice })).toEqual({ kind: 'front' });
  });
});
