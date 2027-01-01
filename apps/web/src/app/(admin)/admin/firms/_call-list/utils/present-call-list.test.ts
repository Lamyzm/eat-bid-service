import { describe, expect, test } from 'bun:test';

import type { OperatorCallFirm } from '@/api/operator-calls';
import { callFirm, callListResponse } from '@/app/(admin)/admin/firms/__fixtures__/calls';
import { CHUNCHEON, firm } from '@/app/(admin)/admin/firms/__fixtures__/firms';

import { blockRecordText, presentCallList, recordFirmsText, seatBlocks } from './present-call-list';
import { inOrder, moved } from './reorder';

const present = (...firms: OperatorCallFirm[]) => presentCallList(callListResponse({ firms }));
const grain = (id: string) =>
  callFirm(id, {
    listed: firm(id, {
      mainAreaCodeValueId: CHUNCHEON.codeValueId,
      items: { kind: 'known', items: ['곡류'] }
    })
  });
const ids = (firms: readonly { id: string }[]) => firms.map(({ id }) => id);

const sent = (id: string, sentOn: string) => ({
  supplierPartyId: id,
  supplierLabel: `보기유통 ${id}`,
  sentOn
});
const unknown = (id: string) =>
  callFirm(id, { listed: firm(id, { mainAreaCodeValueId: null, items: { kind: 'unknown' } }) });

describe('전화할 곳의 글', () => {
  test('세는 기간에 투찰이 없는 업체는 지역·품목 대신 그렇게 적고 묶지 않는다', () => {
    const [unknown] = present(callFirm('1', { listed: null, supplierLabel: null }));
    expect(unknown).toMatchObject({
      name: '이름 없는 업체',
      placeText: '투찰 기록 없음',
      seat: null
    });
  });

  test('이미 기록을 보낸 업체는 가장 최근 업체와 나머지 수로 적는다', () => {
    expect(recordFirmsText([])).toBeNull();
    expect(recordFirmsText([sent('7', '2026-12-28'), sent('8', '2026-12-30')])).toBe(
      '보기유통 8 12월 30일 외 1곳'
    );
    // 묶음의 두 업체가 같은 업체를 알고 있어도 한 번만 센다.
    const firms = present(
      callFirm('1', { seatRecordFirms: [sent('7', '2026-12-28')] }),
      callFirm('2', { seatRecordFirms: [sent('7', '2026-12-28')] })
    );
    expect(blockRecordText(firms)).toBe('보기유통 7 12월 28일');
  });
});

describe('지역·품목 묶음과 차례', () => {
  test('이어 선 같은 지역·품목만 묶고 번호는 목록 전체로 센다', () => {
    const blocks = seatBlocks(present(callFirm('1'), callFirm('2'), grain('3')));
    expect(blocks.map(({ from, firms }) => [from, ids(firms)])).toEqual([
      [1, ['1', '2']],
      [3, ['3']]
    ]);
  });

  test('지역이나 품목을 모르는 업체끼리는 묶지 않는다', () => {
    expect(seatBlocks(present(unknown('1'), unknown('2')))).toHaveLength(2);
  });

  test('묶음 안에서는 한 칸씩, 묶음의 끝에서는 묶음째 옮긴다', () => {
    const firms = present(callFirm('1'), callFirm('2'), grain('3'));
    expect(ids(moved(firms, '1', 'down') ?? [])).toEqual(['2', '1', '3']);
    expect(ids(moved(firms, '2', 'down') ?? [])).toEqual(['3', '1', '2']);
    expect(ids(moved(firms, '3', 'up') ?? [])).toEqual(['3', '1', '2']);
    expect(moved(firms, '1', 'up')).toBeNull();
    expect(moved(firms, '3', 'down')).toBeNull();
  });

  test('옮기는 사이 담긴 업체는 뒤에 서고 빠진 업체는 없어진다', () => {
    const firms = present(grain('3'), callFirm('1'), grain('4'));
    expect(ids(inOrder(firms, ['1', '2', '3']))).toEqual(['1', '3', '4']);
  });
});
