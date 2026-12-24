import { describe, expect, test } from 'bun:test';

import type { IntakeStatusV1Response } from '@/api/intake';

import { regionsResponse } from './__fixtures__/national';
import { loadNational } from './load-national';

const marks = { asOf: '2026-11-23T01:42:00Z' } as IntakeStatusV1Response;

describe('전국 현황판의 첫 읽기', () => {
  test('한 읽기가 실패해도 나머지 답은 그대로 넘긴다', async () => {
    const read = await loadNational({
      readRegions: () => Promise.reject(new Error('지역별 건수를 읽지 못했다')),
      readMarks: () => Promise.resolve(marks)
    });
    expect(read).toEqual({ regions: null, marks });
  });

  test('둘을 한꺼번에 시작해 서로 기다리지 않는다', async () => {
    const started: string[] = [];
    const reads = loadNational({
      readRegions: () => (started.push('건수'), Promise.resolve(regionsResponse())),
      readMarks: () => (started.push('표지'), Promise.resolve(marks))
    });
    expect(started).toEqual(['건수', '표지']);
    await reads;
  });
});
