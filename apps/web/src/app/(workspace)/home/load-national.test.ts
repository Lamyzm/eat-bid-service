import { describe, expect, test } from 'bun:test';

import type { IntakeStatusV1Response } from '@/api/intake';

import { noticesRead, openingsResponse } from './__fixtures__/national';
import { loadNational } from './load-national';

const marks = { asOf: '2026-11-23T01:42:00Z' } as IntakeStatusV1Response;

describe('전국 칸의 첫 읽기', () => {
  test('한 읽기가 실패해도 나머지 칸의 답은 그대로 넘긴다', async () => {
    const openings = openingsResponse();
    const read = await loadNational({
      readOpenings: () => Promise.resolve(openings),
      readNotices: () => Promise.reject(new Error('새 공고를 읽지 못했다')),
      readMarks: () => Promise.resolve(marks)
    });
    expect(read).toEqual({ openings, notices: null, marks });
  });

  test('셋을 한꺼번에 시작해 서로 기다리지 않는다', async () => {
    const started: string[] = [];
    const reads = loadNational({
      readOpenings: () => (started.push('개찰'), Promise.resolve(openingsResponse())),
      readNotices: () => (started.push('공고'), Promise.resolve(noticesRead())),
      readMarks: () => (started.push('표지'), Promise.resolve(marks))
    });
    expect(started).toEqual(['개찰', '공고', '표지']);
    await reads;
  });
});
