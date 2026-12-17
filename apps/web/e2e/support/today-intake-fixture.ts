/**
 * @module 책임: e2e fixture 서버에서 오늘 수집 읽기(`listTodayIntake`)를 표본(`__fixtures__/today-intake`)으로 답한다 — 시도 거름, 회차
 * 줄(`runId`), 쪽 키(`cursor`)를 계약 query 그대로 해석한다.
 */
import { intakeTodayV1Operations } from '@eatbid/contracts/api/v1/intake';

import {
  NOTICE_ROWS,
  RECONCILE_MORE_ROWS,
  RESULT_ROWS,
  todayResponse
} from '../../src/app/(workspace)/analysis/(tabs)/__fixtures__/today-intake';

const PAGE = 20;

export function todayIntakeFixtureResponse(request: Request): Response | undefined {
  const url = new URL(request.url);
  if (url.pathname !== intakeTodayV1Operations.listTodayIntake.openApiPath) return undefined;
  const query = intakeTodayV1Operations.listTodayIntake.querySchema.safeParse(
    Object.fromEntries(url.searchParams)
  );
  if (!query.success) return Response.json({ title: 'bad query' }, { status: 400 });
  const { kind, sido, runId, cursor } = query.data;
  const base = kind === 'notices' ? NOTICE_ROWS : RESULT_ROWS;
  const inSido = <Row extends (typeof base)[number]>(row: Row) =>
    sido === undefined || row.region.sido?.codeValueId === sido;
  // 회차의 모든 줄(앞 3줄 + 펼치면 받는 줄)이다. `runRowCount`는 계약대로 시도 거름 안의 수로 다시 센다.
  const whole = [...base, ...(kind === 'notices' ? RECONCILE_MORE_ROWS : [])].filter(inSido);
  const countOf = (run: string | null) => whole.filter((row) => row.runId === run).length;
  let rows = (
    runId === undefined ? base.filter(inSido) : whole.filter((row) => row.runId === runId)
  ).map((row) => ({ ...row, runRowCount: countOf(row.runId) }));
  if (cursor !== undefined) {
    const at = rows.findIndex((row) => row.auctionAttemptId === cursor);
    if (at < 0) return Response.json({ title: 'cursor gone' }, { status: 400 });
    rows = rows.slice(at + 1);
  }
  const page = rows.slice(0, PAGE);
  const nextCursor = rows.length > PAGE ? (page.at(-1)?.auctionAttemptId ?? null) : null;
  return Response.json(todayResponse(kind, { rows: page, nextCursor }));
}
