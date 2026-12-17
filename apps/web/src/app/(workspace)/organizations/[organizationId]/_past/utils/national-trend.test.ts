import { describe, expect, test } from 'bun:test';

import type { NationalAwardPointsV1Response } from '@eatbid/contracts/api/v1/analysis';

import { instantMilliseconds } from '@/shared/lib/instant-clock';

import { trendLegendRows, trendLines, trendSummary } from './national-trend';

const pp = (value: string) => ({ value, unit: 'percentage-points' as const });
const meat = { kind: 'atom' as const, atom: '육류' as const };
const response = {
  monthly: [
    { item: meat, month: '2026-03', medianAboveFloorPp: pp('0.0500'), count: 9 },
    { item: meat, month: '2026-02', medianAboveFloorPp: pp('0.0400'), count: 2 },
    {
      item: { kind: 'unrestricted' as const },
      month: '2026-02',
      medianAboveFloorPp: pp('0.1000'),
      count: 6
    }
  ]
} satisfies Pick<NationalAwardPointsV1Response, 'monthly'>;

describe('품목별 달 가운데 선', () => {
  test('고른 품목을 판 순서로 달 순 선으로 내고, 품목을 안 고르면 선이 없다', () => {
    const lines = trendLines(response, ['unrestricted', '육류']);
    expect(lines.map((line) => line.label)).toEqual(['육류', '품목 제한 없는 공고']);
    expect(lines[0]?.months.map((month) => month.month)).toEqual(['2026-02', '2026-03']);
    expect(trendLines(response, [])).toEqual([]);
    expect(trendLines({ monthly: null }, ['육류'])).toEqual([]);
  });

  test('넷 이상 고르면 앞 셋만 선으로 낸다', () => {
    const lines = trendLines(response, ['육류', '가금류', '농산물', '수산물', 'unrestricted']);
    expect(lines.map((line) => line.label)).toEqual(['육류', '가금류', '농산물']);
  });

  test('범례 이름은 낙찰 값 가운데 꼴이고 값은 짚은 달의 가운데, 짚지 않았으면 –다', () => {
    const lines = trendLines(response, ['육류', 'unrestricted']);
    expect(trendLegendRows(lines, null).map((row) => [row.name, row.value])).toEqual([
      ['전국 육류 낙찰 값 가운데', '–'],
      ['전국 품목 제한 없는 공고 낙찰 값 가운데', '–']
    ]);
    const march = instantMilliseconds('2026-03-10T02:00:00Z');
    expect(trendLegendRows(lines, march).map((row) => row.value)).toEqual(['+0.050%p', '–']);
  });

  test('숨은 요약은 품목마다 마지막 달 가운데를 하한선과 견준 문장으로 잇고, 선이 없으면 비운다', () => {
    expect(trendSummary(trendLines(response, ['육류', 'unrestricted']))).toBe(
      '전국 품목별 낙찰 값 가운데 선을 그렸어요.' +
        ' 마지막 달인 3월 전국 육류 낙찰 값 가운데는 하한선보다 0.050%p 높아요.' +
        ' 마지막 달인 2월 전국 품목 제한 없는 공고 낙찰 값 가운데는 하한선보다 0.100%p 높아요.'
    );
    const flat = { monthly: [{ ...response.monthly[0], medianAboveFloorPp: pp('0.0000') }] };
    expect(trendSummary(trendLines(flat, ['육류']))).toContain('하한선과 같아요.');
    const below = { monthly: [{ ...response.monthly[0], medianAboveFloorPp: pp('-0.0200') }] };
    expect(trendSummary(trendLines(below, ['육류']))).toContain('하한선보다 0.020%p 낮아요.');
    expect(trendSummary([])).toBe('');
  });
});
