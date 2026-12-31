import { describe, expect, test } from 'bun:test';

import {
  BUSAN,
  CHANGWON,
  GIMHAE,
  NAMHAE,
  UIRYEONG,
  seatAccount,
  seatsResponse
} from '@/app/(admin)/admin/seats/__fixtures__/seats';
import {
  arrangeSeats,
  seatCellLabel,
  seatCellLines,
  seatRows,
  seatTitle,
  sidoOptions,
  sidoSpanAt,
  type SeatBoardView,
  type SeatView
} from './present-seats';

const FIRST: SeatView = { q: '', sidoId: null, showEmpty: false };
const picked = {
  workspaceId: '12',
  name: { kind: 'operator', text: '홍길동' },
  pastBidAreas: [
    { areaCodeValueId: CHANGWON.codeValueId, businessCount: 3 },
    { areaCodeValueId: UIRYEONG.codeValueId, businessCount: 1 }
  ]
} as const;

/** 묶음마다 보이는 지역 이름이다. */
const names = (view: SeatBoardView) =>
  view.sections.map((section) => [
    section.title,
    ...section.rows.map((row) => `${row.sido} ${row.name}`)
  ]);

describe('자리 표에 보일 지역', () => {
  const rows = seatRows(seatsResponse(), null);

  test('처음에는 고객이 있는 지역만 보인다', () => {
    const view = arrangeSeats(rows, FIRST);
    expect(names(view)).toEqual([[null, '경남 김해시']]);
    expect(view.quiet).toEqual([]);
    expect(view.occupiedCount).toBe(1);
  });

  test('빈 지역도 보면 공고가 있는 지역이 먼저 나오고 최근 1년 공고가 없는 지역은 따로 접는다', () => {
    const view = arrangeSeats(rows, { ...FIRST, showEmpty: true });
    expect(names(view)).toEqual([[null, '부산 전체', '경남 김해시', '경남 남해군', '경남 창원시']]);
    expect(view.quiet.map((row) => row.name)).toEqual(['의령군']);
  });

  test('공고를 센 표가 아직 없으면 공고 없는 지역으로 접지 않는다', () => {
    const unknown = seatRows(seatsResponse({ auctionCounts: null }), null);
    const view = arrangeSeats(unknown, { ...FIRST, showEmpty: true });
    expect(view.quiet).toEqual([]);
    expect(view.sections[0]?.rows).toHaveLength(5);
    expect(unknown[0]?.auctionCount).toBeNull();
  });

  test('이름으로 찾으면 비었거나 공고가 없던 지역도 그대로 나온다', () => {
    expect(names(arrangeSeats(rows, { ...FIRST, q: '의령' }))).toEqual([[null, '경남 의령군']]);
    expect(names(arrangeSeats(rows, { ...FIRST, q: '경남 창원' }))).toEqual([
      [null, '경남 창원시']
    ]);
    expect(arrangeSeats(rows, { ...FIRST, q: '없는곳' }).sections).toEqual([]);
  });

  test('시도를 고르면 그 시도만 보이고 고객이 있는 지역 수도 그 안에서 센다', () => {
    const view = arrangeSeats(rows, { ...FIRST, sidoId: BUSAN.codeValueId, showEmpty: true });
    expect(names(view)).toEqual([[null, '부산 전체']]);
    expect(view.occupiedCount).toBe(0);
  });

  test('고객을 고르고 들어오면 그 고객이 투찰한 지역이 비어 있어도 맨 위에 나온다', () => {
    const view = arrangeSeats(seatRows(seatsResponse(), picked), FIRST);
    expect(names(view)).toEqual([
      ['최근 1년에 투찰한 지역', '경남 창원시', '경남 의령군'],
      ['고객이 있는 다른 지역', '경남 김해시']
    ]);
  });
});

describe('자리 표의 칸', () => {
  const [hong, kim, lee] = [
    seatAccount('12', '홍길동'),
    seatAccount('13', '김가람'),
    seatAccount('14', '이든')
  ];

  test('두 명까지 이름을 다 적고 세 명부터 외 몇 명으로 줄인다', () => {
    const first = { text: '홍길동', tone: 'name' } as const;
    expect(seatCellLines([])).toEqual([]);
    expect(seatCellLines([hong!])).toEqual([first]);
    expect(seatCellLines([hong!, kim!])).toEqual([first, { text: '김가람', tone: 'name' }]);
    expect(seatCellLines([hong!, kim!, lee!])).toEqual([first, { text: '외 2명', tone: 'note' }]);
  });

  test('이용권이 없는 고객은 한 명이면 그 말을 적고, 둘이면 이름을 흐리게 하고 낭독 이름이 까닭을 말한다', () => {
    const ended = seatAccount('12', '홍길동', { active: false });
    expect(seatCellLines([ended])).toEqual([
      { text: '홍길동', tone: 'idle' },
      { text: '이용권 없음', tone: 'note' }
    ]);
    expect(seatCellLines([kim!, ended])).toEqual([
      { text: '김가람', tone: 'name' },
      { text: '홍길동', tone: 'idle' }
    ]);
    const row = seatRows(seatsResponse(), null)[1]!;
    expect(seatCellLabel(row, { item: '육류', accounts: [kim!, ended] })).toBe(
      '경남 김해시 육류, 김가람, 홍길동 이용권 없음'
    );
  });

  test('고른 고객이 든 칸은 그 이름을 먼저 적고, 낭독 이름은 줄인 고객까지 모두 읽는다', () => {
    const rows = seatRows(
      seatsResponse({
        occupied: [
          { areaCodeValueId: GIMHAE.codeValueId, item: '육류', accounts: [kim!, lee!, hong!] }
        ]
      }),
      picked
    );
    const row = rows.find((candidate) => candidate.areaCodeValueId === GIMHAE.codeValueId)!;
    const [meat, poultry] = row.cells;
    expect(seatCellLines(meat!.accounts)[0]?.text).toBe('홍길동');
    expect(seatCellLabel(row, meat!)).toBe('경남 김해시 육류, 홍길동, 김가람, 이든');
    expect(seatCellLabel(row, poultry!)).toBe('경남 김해시 가금류, 고객 없음');
    expect(seatTitle(row, '육류')).toBe('경남 김해시 육류');
  });
});

describe('자리 표의 시도', () => {
  test('시도 단추의 이름은 지역 이름의 앞부분이다', () => {
    expect(sidoOptions(seatsResponse().areaGroups)).toEqual([
      { id: BUSAN.codeValueId, name: '부산' },
      { id: '915000', name: '경남' }
    ]);
  });

  test('이어지는 같은 시도는 첫 줄이 그 수만큼 차지하고 나머지 줄은 0이다', () => {
    const rows = seatRows(seatsResponse(), null);
    expect(rows.map((_, index) => sidoSpanAt(rows, index))).toEqual([1, 4, 0, 0, 0]);
  });

  test('투찰한 사업장이 많은 차례로 섞이면 떨어진 같은 시도는 따로 적는다', () => {
    const rows = seatRows(seatsResponse(), null);
    const mixed = [rows[1]!, rows[0]!, rows[2]!, rows[3]!];
    expect(mixed.map((_, index) => sidoSpanAt(mixed, index))).toEqual([1, 1, 2, 0]);
    expect(mixed[2]?.name).toBe(NAMHAE.label!.split('/')[1]!);
  });
});
