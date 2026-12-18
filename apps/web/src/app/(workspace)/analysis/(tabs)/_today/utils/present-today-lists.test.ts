import { describe, expect, test } from 'bun:test';

import {
  NOTICE_ROWS,
  NOTICE_RUNS,
  RECONCILE_MORE_ROWS,
  RESULT_ROWS,
  RESULT_RUNS,
  TODAY_AS_OF,
  todayResponse
} from '@/app/(workspace)/analysis/(tabs)/__fixtures__/today-intake';
import {
  latestRunIdOf,
  noticeRowView,
  presentTodayGroups,
  resultRowView,
  type RunExpansion
} from './present-today-lists';

const none = new Map<string, RunExpansion<(typeof NOTICE_ROWS)[number]>>();

describe('오늘 수집 줄 묶음', () => {
  test('표본 응답은 계약 schema를 통과한다', () => {
    expect(todayResponse('notices').rows).toHaveLength(10);
    expect(todayResponse('results').rows).toHaveLength(6);
  });

  test('줄은 회차마다 묶이고 최근 회차가 먼저 온다', () => {
    const groups = presentTodayGroups(
      { rows: NOTICE_ROWS, expansions: none, latestRunId: null, asOf: TODAY_AS_OF },
      (row) => noticeRowView(row, { latestRunId: null, asOf: TODAY_AS_OF })
    );
    expect(groups.map((group) => group.rows.length)).toEqual([2, 1, 3, 1, 4]);
    const first = groups[0]?.rows[0];
    expect(first?.kind === 'row' ? first.school : null).toBe('동천유치원');
  });

  test('같은 회차에서 같은 학교가 이어지면 둘째 줄부터 학교 대신 품목만 보인다', () => {
    const groups = presentTodayGroups(
      { rows: NOTICE_ROWS, expansions: none, latestRunId: null, asOf: TODAY_AS_OF },
      (row) => noticeRowView(row, { latestRunId: null, asOf: TODAY_AS_OF })
    );
    const rows = groups.flatMap((group) => group.rows).filter((item) => item.kind === 'row');
    const daejeon = rows.filter((row) => row.school === '대전신일여자고등학교');
    // 08:50 회차 셋은 묶이고, 08:40 회차의 넷째 줄은 회차가 달라 다시 학교 이름을 쓴다.
    expect(daejeon.map((row) => row.sameAsAbove)).toEqual([false, true, true, false]);
    // 회차 첫 줄은 위 회차의 같은 학교와 묶지 않는다.
    expect(groups.every((group) => group.rows[0]?.kind !== 'row' || !group.rows[0].sameAsAbove)).toBe(true);
  });

  test('여러 품목은 넣을 공고와 같이 첫 품목 외 N으로 접고 전문은 따로 든다', () => {
    const groups = presentTodayGroups(
      { rows: NOTICE_ROWS, expansions: none, latestRunId: null, asOf: TODAY_AS_OF },
      (row) => noticeRowView(row, { latestRunId: null, asOf: TODAY_AS_OF })
    );
    const rows = groups.flatMap((group) => group.rows).filter((item) => item.kind === 'row');
    const dongcheon = rows.find((row) => row.school === '동천유치원');
    expect(dongcheon).toMatchObject({
      item: '육류 외 1',
      itemFull: '육류, 가금류',
      headTitle: '동천유치원 · 육류, 가금류'
    });
    const single = rows.find((row) => row.item === '부식류');
    expect(single?.itemFull).toBeNull();
  });

  test('회차 줄이 다 보이지 않으면 끝에 `HH:MM에 받은 N건 중 M건 더 보기` 줄을 둔다', () => {
    const groups = presentTodayGroups(
      { rows: NOTICE_ROWS, expansions: none, latestRunId: null, asOf: TODAY_AS_OF },
      (row) => noticeRowView(row, { latestRunId: null, asOf: TODAY_AS_OF })
    );
    const last = groups.at(-1)?.rows.at(-1);
    expect(last).toMatchObject({ kind: 'more', text: '07:02에 받은 17건 중 14건 더 보기' });
    // 줄이 다 보이는 회차에는 더 보기 줄이 없다.
    expect(groups[0]?.rows.every((item) => item.kind === 'row')).toBe(true);
  });

  test('펼친 회차는 받은 줄을 더하고 다 받으면 더 보기 줄을 거둔다', () => {
    const run = NOTICE_RUNS[0]!.runId;
    const expansions = new Map([[run, { rows: RECONCILE_MORE_ROWS, nextCursor: null, loading: false }]]);
    const groups = presentTodayGroups(
      { rows: NOTICE_ROWS, expansions, latestRunId: null, asOf: TODAY_AS_OF },
      (row) => noticeRowView(row, { latestRunId: null, asOf: TODAY_AS_OF })
    );
    const reconcile = groups.at(-1)!;
    expect(reconcile.rows).toHaveLength(17);
    expect(reconcile.rows.some((item) => item.kind === 'more')).toBe(false);
  });

  test('새 공고 줄은 학교·지역·원 금액·`HH:MM 받음`을 낸다', () => {
    const view = noticeRowView(NOTICE_ROWS[0]!, { latestRunId: null, asOf: TODAY_AS_OF });
    expect(view).toMatchObject({
      school: '성지여자고등학교',
      region: '경남 창원시',
      amount: '15,168,893원',
      arrived: '09:50 받음',
      fresh: false
    });
  });

  test('개찰 결과 줄은 낙찰 값 소수 셋과 `10:00 개찰 · HH:MM 받음`, 낙찰 업체 실명과 참여 수를 낸다', () => {
    const view = resultRowView(RESULT_ROWS[0]!, { latestRunId: null, asOf: TODAY_AS_OF });
    expect(view).toMatchObject({
      awarded: '90.074%',
      winner: '올담축산',
      participants: '참여 20곳',
      times: '10:00 개찰 · 10:22 받음'
    });
  });

  test('낙찰 판정을 못 본 줄은 유찰로 단정하지 않고 결과 모름과 –로 둔다', () => {
    const view = resultRowView(RESULT_ROWS[5]!, { latestRunId: null, asOf: TODAY_AS_OF });
    expect(view).toMatchObject({ awarded: '–', winner: '결과 모름', participants: null });
  });

  test('마지막 회차 줄만 받은 뒤 10분 동안 새 줄로 표시한다', () => {
    const latest = latestRunIdOf(RESULT_RUNS);
    expect(latest).toBe(RESULT_RUNS[3]!.runId);
    const latestOfRows = RESULT_ROWS[0]!.runId;
    expect(resultRowView(RESULT_ROWS[0]!, { latestRunId: latestOfRows, asOf: '2026-12-11T01:31:00Z' }).fresh).toBe(true);
    expect(resultRowView(RESULT_ROWS[0]!, { latestRunId: latestOfRows, asOf: '2026-12-11T01:32:00Z' }).fresh).toBe(false);
    expect(resultRowView(RESULT_ROWS[3]!, { latestRunId: latestOfRows, asOf: '2026-12-11T01:15:00Z' }).fresh).toBe(false);
  });

  test('회차 기록이 없는 줄은 받은 시각과 무관하게 맨 아래 한 묶음이다', () => {
    const orphan = { ...NOTICE_ROWS[0]!, auctionAttemptId: '7999', runId: null, arrivedAt: '2026-12-11T01:45:00Z' };
    const groups = presentTodayGroups(
      { rows: [orphan, ...NOTICE_ROWS], expansions: none, latestRunId: null, asOf: TODAY_AS_OF },
      (row) => noticeRowView(row, { latestRunId: null, asOf: TODAY_AS_OF })
    );
    expect(groups.at(-1)?.key).toBe('none');
    expect(groups.at(-1)?.rows).toHaveLength(1);
  });

  test('판정은 있는데 낙찰 업체 이름 관측만 없으면 업체 이름 없음이다', () => {
    const row = { ...RESULT_ROWS[0]!, winner: { supplierPartyId: '501', label: null } };
    expect(resultRowView(row, { latestRunId: null, asOf: TODAY_AS_OF }).winner).toBe('업체 이름 없음');
  });

  test('정리 회차는 마지막 회차로 고르지 않는다', () => {
    expect(latestRunIdOf([NOTICE_RUNS[0]!])).toBeNull();
  });
});
