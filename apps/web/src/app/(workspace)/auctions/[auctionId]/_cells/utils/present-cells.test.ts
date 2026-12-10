import { describe, expect, test } from 'bun:test';

import { BANNED_COPY_RULES } from '@/app/(workspace)/auctions/[auctionId]/__fixtures__/banned-copy';
import { itemCells } from '@/app/(workspace)/auctions/[auctionId]/__fixtures__/detail';
import { itemsText, manWonText } from './cells-text';
import { areaLayerTitle, presentCells, presentCellsPanel, presentSchool } from './present-cells';

function view(input: Parameters<typeof itemCells>[0] = {}) {
  const section = presentCells({ kind: 'cells', response: itemCells(input) }, '1');
  if (section?.kind !== 'cells') throw new Error('칸 판이 나와야 한다');
  return section.view;
}

describe('같은 지역·같은 품목 공고 판 조립', () => {
  test('이 공고 칸에 가운데 값이 있으면 그 칸의 공고 수·기초금액·참여를 문장으로 말한다', () => {
    const cells = view();
    expect(cells.conditions).toEqual([
      { label: '참가제한지역', value: '김해시' },
      { label: '낙찰하한율', value: '90%' },
      { label: '품목', value: '육류' }
    ]);
    expect(cells.scope).toEqual(['이 조건에 맞는 공고가 9월부터 11월까지 112건 있었어요.']);
    expect(cells.summary).toEqual(['기초금액은 보통 1,007만 원이에요.', '참여 업체는 보통 68곳이에요.']);
    expect(cells.note).toBeNull();
    expect(cells.caption).toBe('품목별 공고, 12월 9일 오후 8시 기준');
  });

  test('이 공고 칸이 작으면 지역 전체의 값임을 주어로 밝히고, 같은 품목 공고 수는 그 뒤에 따로 말한다', () => {
    const cells = view({ ownStatistics: false });
    expect(cells.conditions.map((condition) => condition.label)).toEqual([
      '참가제한지역',
      '낙찰하한율'
    ]);
    expect(cells.scope).toEqual(['이 조건에 맞는 공고가 9월부터 11월까지 198건 있었어요.']);
    expect(cells.summary[0]).toBe('이 지역 공고의 기초금액은 보통 981만 원이에요.');
    expect(cells.note).toBe('이 중 품목이 같은 공고는 4건이에요.');
  });

  test('층 제목은 품목 조건이 있을 때만 같은 품목을 말한다', () => {
    const own = presentCells({ kind: 'cells', response: itemCells() }, '1');
    const wide = presentCells({ kind: 'cells', response: itemCells({ ownStatistics: false }) }, '1');
    if (own === null || wide === null) throw new Error('판이 나와야 한다');
    expect(areaLayerTitle(own)).toBe('같은 지역·같은 품목');
    expect(areaLayerTitle(wide)).toBe('같은 지역');
    expect(areaLayerTitle({ kind: 'area-unknown' })).toBe('같은 지역·같은 품목');
  });

  test('품목별 표는 작은 칸을 한 줄로 모으고 품목 모름과 합계를 끝에 둔다', () => {
    const rows = view().rows;
    expect(rows.map((row) => row.label)).toEqual([
      '육류',
      '품목 제한 없음',
      '그 밖의 품목(1가지)',
      '품목 정보 없음',
      '전체'
    ]);
    expect(rows[0]).toMatchObject({
      isThisAuction: true,
      rounds: '112건',
      participation: '68곳',
      baseAmount: '1,007만 원'
    });
    expect(rows[2]).toMatchObject({ rounds: '3건', baseAmount: '–' });
  });

  test('판은 낙찰 값(%)을 말하지 않는다', () => {
    const cells = view();
    const text = [
      ...cells.scope,
      ...cells.summary,
      cells.caption,
      ...cells.rows.flatMap((row) => Object.values(row))
    ].join(' ');
    expect(text).not.toMatch(/\d+\.\d+%/);
    expect(text).not.toContain('낙찰 값');
  });

  test('지역이 둘 이상이면 첫 지역은 주소 없이, 나머지는 area로 고른다', () => {
    const areas = view({ areaId: '15670' }).areas;
    expect(areas.map((area) => [area.label, area.href, area.current])).toEqual([
      ['김해시', '/auctions/1', false],
      ['양산시', '/auctions/1?area=15670', true]
    ]);
  });

  test('원자 둘은 받침에 맞춰 와·과로 잇고 셋 이상은 쉼표로 잇는다', () => {
    expect(itemsText({ kind: 'items', items: ['육류', '가금류'] })).toBe('육류와 가금류');
    expect(itemsText({ kind: 'items', items: ['가공식품', '육류'] })).toBe('가공식품과 육류');
    expect(itemsText({ kind: 'items', items: ['육류', '가금류', '수산물'] })).toBe(
      '육류, 가금류, 수산물'
    );
  });

  test('기초금액은 만 원으로 반올림한다', () => {
    expect(manWonText('10074500.00')).toBe('1,007만 원');
    expect(manWonText('3775000.00')).toBe('378만 원');
    expect(manWonText('4999.00')).toBe('0만 원');
  });

  test('못 그리는 갈래는 까닭별로 나뉘고 없는 공고면 판을 두지 않는다', () => {
    const meta = itemCells().meta;
    expect(presentCells(null, '1')).toEqual({ kind: 'failed' });
    expect(presentCells({ kind: 'not-found' }, '1')).toBeNull();
    expect(
      presentCells(
        { kind: 'cells', response: { organization: null, result: { kind: 'area-unobserved' }, meta } },
        '1'
      )
    ).toEqual({ kind: 'area-unknown' });
    expect(
      presentCells(
        {
          kind: 'cells',
          response: { organization: null, result: { kind: 'floor-rate-unobserved' }, meta }
        },
        '1'
      )
    ).toEqual({ kind: 'floor-unknown' });
  });

  test('판의 문장은 값을 넣으라고 시키지 않는다', () => {
    const cells = view();
    const text = [...cells.scope, ...cells.summary, cells.caption].join(' ');
    for (const rule of BANNED_COPY_RULES) expect(text.match(rule.pattern)).toBeNull();
  });

  test('학교 층은 직전 12달 공고 수와 가운데 값을 말하고, 앞선 공고가 없을 때만 첫 공고 표지를 낸다', () => {
    expect(presentSchool(itemCells().organization)).toEqual({
      kind: 'history',
      scope: '이 학교는 최근 1년 동안 공고를 14건 냈어요.',
      summary: ['기초금액은 보통 266만 원이에요.', '참여 업체는 보통 4곳이에요.']
    });
    expect(presentSchool(itemCells({ schoolRounds: 3 }).organization)).toMatchObject({
      summary: []
    });
    expect(presentSchool(itemCells({ schoolRounds: 0 }).organization)).toEqual({
      kind: 'first',
      label: '첫 공고'
    });
    expect(
      presentSchool(itemCells({ schoolRounds: 0, schoolPriorRounds: 3 }).organization)
    ).toEqual({
      kind: 'history',
      scope: '이 학교가 최근 1년 동안 낸 공고는 없어요.',
      summary: []
    });
    expect(presentSchool(itemCells({ schoolRounds: null }).organization)).toBeNull();
  });

  test('판을 못 읽으면 학교 층 없이 실패 한 덩이만 남는다', () => {
    expect(presentCellsPanel(null, '1')).toEqual({ school: null, section: { kind: 'failed' } });
    expect(presentCellsPanel({ kind: 'not-found' }, '1')).toBeNull();
  });
});
