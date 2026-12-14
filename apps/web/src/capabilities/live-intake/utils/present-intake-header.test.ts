import { describe, expect, test } from 'bun:test';

import type { IntakeStatusV1Response } from '@/api/intake';
import { presentIntakeHeader, type IntakeHeaderInput } from './present-intake-header';

const status: IntakeStatusV1Response = {
  notices: { state: 'fresh', lastPublishedAt: '2026-12-14T01:30:00Z', runningSince: null },
  results: { state: 'fresh', lastPublishedAt: '2026-12-14T01:35:00Z', runningSince: null },
  visible: { openAuctionBuildId: '41', roundSummaryBuildId: '17' },
  asOf: '2026-12-14T01:42:30Z'
};

const input = (overrides: Partial<IntakeHeaderInput>): IntakeHeaderInput => ({
  noun: '결과',
  lane: 'results',
  status,
  showCollecting: false,
  batch: null,
  queued: 0,
  outside: 0,
  reload: false,
  paused: false,
  ...overrides
});

describe('수집 머리 view', () => {
  test('보는 갈래의 마지막 수집 시각을 쓴다', () => {
    expect(presentIntakeHeader(input({})).lane).toEqual({
      kind: 'quiet',
      text: '마지막 수집 7분 전'
    });
    expect(presentIntakeHeader(input({ lane: 'notices', noun: '공고' })).lane).toEqual({
      kind: 'quiet',
      text: '마지막 수집 12분 전'
    });
  });

  test('다시 읽기가 기다리는 줄보다, 기다리는 줄이 조건 밖 알림보다 앞선다', () => {
    expect(presentIntakeHeader(input({ reload: true, queued: 3, outside: 2 })).waiting).toEqual({
      kind: 'reload',
      text: '새 결과가 있어요 · 다시 불러오기'
    });
    expect(presentIntakeHeader(input({ queued: 3, outside: 2 })).waiting).toEqual({
      kind: 'queued',
      text: '새 3건 · 맨 위로'
    });
    expect(
      presentIntakeHeader(input({ noun: '공고', lane: 'notices', outside: 2 })).waiting
    ).toEqual({
      kind: 'outside',
      text: '새 공고 2건 · 지금 조건 밖'
    });
  });

  test('멈춤 단추 이름은 그대로이고 팁 글이 할 일을 말한다', () => {
    expect(presentIntakeHeader(input({})).pauseHint).toBe('자동 반영 멈추기');
    expect(presentIntakeHeader(input({ paused: true })).pauseHint).toBe('자동 반영 다시 켜기');
  });

  test('표지를 못 읽으면 시각 자리만 비우고 나머지는 그대로다', () => {
    const view = presentIntakeHeader(input({ status: null, queued: 1 }));
    expect(view.lane).toEqual({ kind: 'unknown', text: '마지막 수집 –' });
    expect(view.waiting.kind).toBe('queued');
  });
});
