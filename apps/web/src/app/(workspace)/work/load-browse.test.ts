import { describe, expect, test } from 'bun:test';

import type { MyBidBoardRead } from '@/api/account';

import { loadBrowse } from './load-browse';

const never = async (): Promise<MyBidBoardRead> => {
  throw new Error('읽으면 안 된다');
};
const board = (response: unknown) => async () => ({ kind: 'board', response }) as MyBidBoardRead;

describe('운영자 둘러보기 읽기(load-browse)', () => {
  test('업체 번호가 틀리면 서버에 묻지 않고 업체 없음이다', async () => {
    expect(await loadBrowse({ firm: 'abc', readBrowse: never })).toEqual({
      kind: 'firm-not-found'
    });
  });

  test('권한 없음과 업체 없음은 서버가 준 갈래 그대로다', async () => {
    for (const kind of ['forbidden', 'firm-not-found'] as const) {
      const read = async () => ({ kind }) as MyBidBoardRead;
      expect(await loadBrowse({ firm: '77', readBrowse: read })).toEqual({ kind });
    }
  });

  test('읽기가 실패하면 조회 실패다', async () => {
    expect(await loadBrowse({ firm: '77', readBrowse: never })).toEqual({ kind: 'failed' });
  });

  test('응답에 둘러본 업체가 없으면 내 목록을 그 업체 목록처럼 보이지 않고 실패로 닫는다', async () => {
    const read = board({ rows: [], asOf: '2026-12-24T00:00:00Z' });
    expect(await loadBrowse({ firm: '77', readBrowse: read })).toEqual({ kind: 'failed' });
  });
});
