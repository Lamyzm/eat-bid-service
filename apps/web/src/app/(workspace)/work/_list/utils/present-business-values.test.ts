import { describe, expect, test } from 'bun:test';

import {
  LONG_BUSINESS_NAMES,
  LONG_NAME_CELLS
} from '@/entities/bid-value-cell/__fixtures__/long-business-names';

import { WORK_BUSINESSES, WORK_ROWS } from '@/app/(workspace)/work/__fixtures__/work-board';
import { presentWorkBusinesses } from '@/app/(workspace)/work/_utils/present-work-businesses';
import {
  GRAY_NAMES_SHOWN,
  VALUE_ENTRIES_SHOWN,
  presentBusinessValues
} from './present-business-values';

const businesses = presentWorkBusinesses(WORK_BUSINESSES, []);
const cellsOf = (auctionId: string) =>
  WORK_ROWS.find((row) => row.auctionId === auctionId)!.businessCells;

describe('줄의 사업장 값 칸(present-business-values)', () => {
  test('값이 나오는 사업장은 칸으로 두고 지역 미정 사업장은 줄에 두지 않는다', () => {
    const values = presentBusinessValues(cellsOf('501'), businesses, []);
    expect(values.view.kind).toBe('values');
    if (values.view.kind !== 'values') return;
    expect(values.view.entries).toHaveLength(VALUE_ENTRIES_SHOWN);
    expect(values.view.folds.map((fold) => fold.length)).toEqual([7, 6, 8 - VALUE_ENTRIES_SHOWN]);
    const shown = [
      ...values.view.entries.map((entry) => entry.name),
      ...values.view.all.map((entry) => entry.name)
    ];
    expect(shown).not.toContain(LONG_BUSINESS_NAMES[8]);
    expect(shown).not.toContain(LONG_BUSINESS_NAMES[9]);
    expect(values.mark).toBe('value-ready');
  });

  test('좁은 폭 글은 값 범위와 계산 전 수를 소수 셋으로 낸다', () => {
    const { summary } = presentBusinessValues(cellsOf('501'), businesses, []);
    expect(summary.text).toBe('90.018–90.113%');
    expect(summary.rest).toBe('계산 전 1곳');
    expect(summary.dim).toBe(false);
  });

  test('이 공고 지역 밖 사업장은 줄에 두지 않는다', () => {
    const values = presentBusinessValues(cellsOf('503'), businesses, []);
    if (values.view.kind !== 'values') throw new Error('값 칸이어야 한다');
    expect(values.view.entries.map((entry) => entry.businessId)).toEqual(['101', '103', '105']);
    expect(values.view.folds[2]!.map((entry) => entry.name)).toEqual([LONG_BUSINESS_NAMES[6]]);
  });

  test('접은 사업장은 이름과 칸에 보일 글을 팁 한 줄로 들고, 칸을 덜 두면 그만큼 더 접는다', () => {
    const values = presentBusinessValues(cellsOf('501'), businesses, []);
    if (values.view.kind !== 'values') throw new Error('값 칸이어야 한다');
    const afterThree = values.view.folds[2]!;
    expect(afterThree[3]).toEqual({ name: LONG_BUSINESS_NAMES[6], text: '계산 전', model: null });
    expect(afterThree[4]!.text).toBe('90.044% 전국 값');
    expect(values.view.folds[0]![0]!.name).toBe(LONG_BUSINESS_NAMES[1]);
  });

  test('값 칸에는 그 값을 낸 모델 이름만 달고, 선정 모델 값과 다른 칸·값이 아닌 칸에는 달지 않는다', () => {
    const cells = cellsOf('501') ?? [];
    const models = cells.map((entry, index) => {
      const value = entry.cell.state === 'value' ? entry.cell.position : null;
      // 첫 사업장은 선정 모델(V6) 값이 칸 값과 같고, 둘째는 다르다(물러선 값).
      const v6 = index === 1 && value !== null
        ? { ...value, baseRelativeRate: { ...value.baseRelativeRate, value: '99.0000' } }
        : value;
      return {
        registeredBusinessId: entry.registeredBusinessId,
        selection: {
          modelId: 'v6',
          reason: 'leader' as const,
          windowFrom: '2026-06',
          windowTo: '2026-11',
          ruleVersion: 'sel-2026-12-16',
          scoreComputedAt: null
        },
        windowAuctions: 30,
        models: [{ modelId: 'v6', value: v6, windowWins: 6 }]
      };
    });
    const values = presentBusinessValues(cells, businesses, [], models);
    if (values.view.kind !== 'values') throw new Error('값 칸이어야 한다');
    expect(values.view.entries[0]).toMatchObject({ businessId: '101', model: 'V6' });
    expect(values.view.entries[1]?.model).toBeNull();
    const notValue = values.view.all.find((entry) => entry.text === '계산 전');
    expect(notValue?.model).toBeNull();
  });

  test('값이 나오는 사업장이 모두 값을 드리지 않는 공고면 칸 하나로 접는다', () => {
    const values = presentBusinessValues(cellsOf('505'), businesses, []);
    expect(values.view.kind).toBe('not-offered');
    expect(values.mark).toBe('no-value');
    expect(values.summary.dim).toBe(true);
  });

  test('값이 나오는 사업장이 없으면 지역 미정 사업장 이름을 셋까지 두고 나머지는 센다', () => {
    const allGray = WORK_BUSINESSES.map((business) => ({
      registeredBusinessId: business.businessId,
      cell: { state: 'not-receiving' as const, reason: 'area-unset' as const }
    }));
    const values = presentBusinessValues(allGray, businesses, []);
    expect(values.view).toMatchObject({ kind: 'not-receiving-only', more: 10 - GRAY_NAMES_SHOWN });
  });

  test('계산 전 칸만 있으면 줄 앞 모양은 계산 전이다', () => {
    const pending = [{ registeredBusinessId: '101', cell: { state: 'not-computed' as const } }];
    const values = presentBusinessValues(pending, businesses, []);
    expect(values.mark).toBe('value-pending');
    expect(values.summary).toEqual({ text: '계산 전', rest: null, dim: true });
  });

  test('사업장 조건을 고르면 고른 사업장 칸만 둔다', () => {
    const values = presentBusinessValues(cellsOf('501'), businesses, ['102']);
    if (values.view.kind !== 'values') throw new Error('값 칸이어야 한다');
    expect(values.view.entries.map((entry) => entry.businessId)).toEqual(['102']);
  });

  test('긴 이름 10곳 표본은 지역 밖과 지역 미정을 빼고 모든 갈래를 이름과 함께 그린다', () => {
    const cells = LONG_NAME_CELLS.map((entry, index) => ({
      ...entry,
      registeredBusinessId: WORK_BUSINESSES[index]!.businessId
    }));
    const values = presentBusinessValues(cells, businesses, []);
    if (values.view.kind !== 'values') throw new Error('값 칸이어야 한다');
    const names = [
      ...values.view.entries.map((entry) => entry.name),
      ...values.view.folds[2]!.map((entry) => entry.name)
    ];
    expect(names.toSorted()).toEqual(LONG_BUSINESS_NAMES.slice(0, 8).toSorted());
  });
});
