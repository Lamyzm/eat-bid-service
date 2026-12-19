import { describe, expect, test } from 'bun:test';

import {
  RESULTS_NOW,
  kst,
  myLedgerResponse
} from '@/app/(workspace)/results/__fixtures__/my-results';

import { OPENING_BOARD_STACK_ROWS, presentOpeningBoard } from './present-opening-board';

const ids = ['101', '102', '103', '104', '105', '106', '107', '108', '109', '110'];

function today() {
  const day = myLedgerResponse({
    businessIds: [],
    allBusinessIds: ids,
    month: null,
    result: null,
    cursor: null,
    ids: [],
    openingDay: true
  }).openingDay;
  if (day === null || day === undefined) throw new Error('개표판 하루가 없다');
  return day;
}

describe('결과 머리 개표판(#1143)', () => {
  test('오늘이면 제목·열린 공고 수·결과 말별 줄 수를 싣고 개찰 전 칸과 지금 선을 둔다', () => {
    const day = today();
    const view = presentOpeningBoard({ day, live: new Map(), now: RESULTS_NOW });
    expect(view.title).toBe('12월 14일(월) 개찰');
    expect(view.today).toBe(true);
    expect(view.notices).toBe(String(new Set(day.rows.map((row) => row.auctionId)).size));
    expect(view.lines).toBe(`${day.total}줄`);
    expect(view.cells.map((cell) => cell.label)).toEqual([
      '낙찰',
      '하한 위',
      '하한미달',
      '유찰',
      '결과 모름',
      '명단 나오기 전',
      '개찰 전'
    ]);
    const before = day.rows.filter((row) => row.state.kind === 'before-opening').length;
    expect(view.cells.at(-1)?.count).toBe(`${before}줄`);
    expect(view.now).toEqual({ label: '지금 11:20', left: (140 / 360) * 100 });
    // 시안 fixture는 10:00에 공고 넷이 한꺼번에 열린다.
    expect(view.peak).toBe('10시 정각에 내 공고 4건이 한꺼번에 개찰됐어요.');
    expect(view.cut).toBeNull();
  });

  test('칸은 10분으로 묶어 시각 차례로 서고 모양은 낙찰부터 기다림 차례로 쌓는다', () => {
    const view = presentOpeningBoard({ day: today(), live: new Map(), now: RESULTS_NOW });
    expect(view.columns.map((column) => column.time)).toEqual([
      '09:30',
      '10:00',
      '11:00',
      '13:00',
      '14:00'
    ]);
    expect(view.columns.reduce((sum, column) => sum + column.lines, 0)).toBe(today().total);
    expect(view.ticks.map((tick) => tick.label)).toEqual([
      '09시',
      '10시',
      '11시',
      '12시',
      '13시',
      '14시',
      '15시'
    ]);
    expect(
      view.columns
        .at(-1)
        ?.stacks.flat()
        .every((entry) => entry.mark === 'before-opening')
    ).toBe(true);
  });

  test('즉시 반영으로 바뀐 결과 말이 장부를 다시 읽기 전에도 판에 서고, 축 밖 개찰은 축을 넓힌다', () => {
    const day = today();
    const pending = day.rows.find(
      (row) => row.state.kind === 'opened' && row.state.result === 'roster-pending'
    );
    if (pending === undefined) throw new Error('명단 나오기 전 줄이 없다');
    const view = presentOpeningBoard({
      day: {
        ...day,
        rows: [
          ...day.rows,
          {
            auctionId: '1',
            businessId: '101',
            openedAt: kst('2026-12-14', '16:30'),
            state: { kind: 'before-opening' }
          }
        ],
        total: day.total + 1
      },
      live: new Map([[`${pending.auctionId}-${pending.businessId}`, 'won']]),
      now: RESULTS_NOW
    });
    const won = view.cells.find((cell) => cell.key === 'won');
    const base = presentOpeningBoard({ day, live: new Map(), now: RESULTS_NOW }).cells.find(
      (cell) => cell.key === 'won'
    );
    expect(Number.parseInt(won?.count ?? '', 10)).toBe(Number.parseInt(base?.count ?? '', 10) + 1);
    expect(view.ticks.at(-1)?.label).toBe('17시');
  });

  test('한 칸이 한 열을 넘으면 낙찰이 든 첫 열이 왼쪽에 서고 넘친 줄만 둘째 열로 간다', () => {
    const day = today();
    const at = kst('2026-12-14', '11:00');
    const many = Array.from({ length: OPENING_BOARD_STACK_ROWS + 2 }, (_unused, index) => ({
      auctionId: String(800 + index),
      businessId: '101',
      openedAt: at,
      state:
        index === OPENING_BOARD_STACK_ROWS + 1
          ? ({ kind: 'opened', result: 'won' } as const)
          : ({ kind: 'opened', result: 'below-floor' } as const)
    }));
    const view = presentOpeningBoard({
      day: { ...day, rows: many, total: many.length },
      live: new Map(),
      now: RESULTS_NOW
    });
    const stacks = view.columns[0]?.stacks ?? [];
    expect(stacks.map((stack) => stack.length)).toEqual([OPENING_BOARD_STACK_ROWS, 2]);
    expect(stacks[0]?.[0]?.mark).toBe('my-win');
  });

  test('지난 날도 요약 칸 수는 같고 지금 선을 두지 않으며 잘렸으면 전체와 그린 줄 수를 말한다', () => {
    const day = today();
    const view = presentOpeningBoard({
      day: { ...day, today: false, total: day.total + 5 },
      live: new Map(),
      now: RESULTS_NOW
    });
    expect(view.cells).toHaveLength(7);
    expect(view.now).toBeNull();
    expect(view.cut).toEqual({ total: `${day.total + 5}줄`, shown: `${day.rows.length}줄` });
    // 오늘 아침 9시 전에는 가장 큰 덩어리가 아직 오지 않았다.
    expect(
      presentOpeningBoard({ day, live: new Map(), now: kst('2026-12-14', '08:50') }).peak
    ).toBe('10시 정각에 내 공고 4건이 한꺼번에 개찰돼요.');
  });
});
