import { describe, expect, test } from 'bun:test';

import type { EnteredValue, OfferState } from '@/entities/own-value/utils/own-value';
import { cellMarks, cellsPerRow, columnMarks, markShape } from './notice-marks';
import type { OwnLine } from '@/app/(workspace)/work/_utils/notice-own';

const VALUE: OfferState = { kind: 'value', value: { percent: '90.012%', won: '1000' } };
const NONE: OfferState = { kind: 'none', byFloorRate: true };
const LATER: OfferState = { kind: 'not-computed' };
const ENTERED: EnteredValue = { percent: '90.100%', won: '1001' };

const lines = (...owns: readonly (readonly [OfferState, EnteredValue?])[]): readonly OwnLine[] =>
  owns.map(([offer, entered], index) => ({
    businessId: String(index + 1),
    name: `예시${index + 1}`,
    own: { entered: entered ?? null, offer }
  }));

describe('목록 줄의 사업장 표시(notice-marks)', () => {
  test('한 곳은 값과 금액, 세 곳까지는 값 열, 네 곳부터는 작은 칸이다', () => {
    expect([0, 1, 2, 3, 4, 14].map(markShape)).toEqual([
      'one',
      'one',
      'columns',
      'columns',
      'cells',
      'cells'
    ]);
  });

  test('열 칸까지 한 줄이고 넘으면 줄마다 비슷한 수로 나눈다', () => {
    expect([4, 10, 11, 14, 21].map(cellsPerRow)).toEqual([4, 10, 6, 7, 7]);
  });

  test('칸의 자리가 곧 사업장이라 값이 없는 사업장의 칸도 남는다', () => {
    const { cells, note, spoken } = cellMarks(lines([VALUE, ENTERED], [NONE], [VALUE], [VALUE]));
    expect(cells.map(({ mark }) => mark)).toEqual(['entered', 'none', 'offer', 'offer']);
    expect(note).toEqual({ text: '넣음 1곳', isEntered: true });
    expect(spoken).toBe('eatbid 추천 2곳');
  });

  test('추천만 있으면 범례가 말하므로 칸 아래를 비운다', () => {
    expect(cellMarks(lines([VALUE], [{ kind: 'locked' }])).note).toBeNull();
  });

  test('값이 하나도 없으면 까닭을 적고, 곧 나올 값이 있으면 그것을 먼저 말한다', () => {
    expect(cellMarks(lines([NONE], [NONE])).note).toEqual({ text: '값 없음', isEntered: false });
    expect(columnMarks(lines([NONE], [LATER]))).toEqual({ kind: 'absent', text: '계산 전' });
  });

  test('값 열은 사업장마다 하나이고 한 곳이라도 값이 있으면 모두 선다', () => {
    const columns = columnMarks(lines([NONE], [VALUE], [NONE, ENTERED]));
    expect(columns.kind === 'columns' && columns.marks.map(({ face }) => face.main)).toEqual([
      { kind: 'absent', reason: 'not-offered' },
      { kind: 'value', percent: '90.012%' },
      { kind: 'value', percent: '90.100%' }
    ]);
  });
});
