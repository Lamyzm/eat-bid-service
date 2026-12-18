/**
 * @module 책임: 오늘 수집 두 칸(새 공고·개찰 결과)의 줄을 회차 묶음(회차마다 앞 줄 + `이 회차 N건` 줄)과 줄 표시 모델(학교·지역·금액/낙찰
 * 값·`HH:MM 받음`·마지막 회차 표시)로 옮긴다(web redesign 05 §5.5, L3 결정).
 *
 * 묶음은 서버가 붙인 `runId` 그대로다 — 받은 시각으로 회차를 다시 짐작하지 않는다. 회차 기록이 없는 줄(`runId` null)은 맨 아래 한 묶음이다.
 */
import type { IntakeTodayNoticeRow, IntakeTodayResultRow } from '@/api/intake';
import type { LiveGroup, LiveRowKeying } from '@/capabilities/live-intake';
import { Temporal } from '@eatbid/domain';
import { summarizeItemLabel } from '@/entities/item/item-label';
import { formatCount, formatValuePercent, formatWon } from '@/shared/lib/number-format';

type TodayWireRow = IntakeTodayNoticeRow | IntakeTodayResultRow;

/** 마지막 회차의 줄을 눈에 띄게 두는 시간이다(L3 결정 "마지막 회차의 줄은 10분 동안 표시"). */
export const FRESH_MINUTES = 10;
const NO_RUN = 'none';
const SEOUL = 'Asia/Seoul';

/** 줄 정체성은 공고 시도 id다. 이름·공고번호를 key로 쓰지 않는다(AGENTS 2). */
export const todayRowKey = (row: TodayWireRow): string => row.auctionAttemptId;

/** 받은 시각 늦은 순, 같으면 공고 id 큰 순이다 — 서버의 회차 안 차례와 같다. id는 길이를 먼저 견줘 십진 문자열 그대로 견준다. */
export function compareTodayRows(left: TodayWireRow, right: TodayWireRow): number {
  const byArrival = Temporal.Instant.compare(
    Temporal.Instant.from(right.arrivedAt),
    Temporal.Instant.from(left.arrivedAt)
  );
  if (byArrival !== 0) return byArrival;
  const a = left.auctionAttemptId;
  const b = right.auctionAttemptId;
  return a.length === b.length ? (a < b ? 1 : a > b ? -1 : 0) : b.length - a.length;
}

/** 오늘 수집 줄은 시도 거름을 읽기 조건으로 받으므로 받은 줄은 모두 지금 조건 안이다. */
export function todayKeying<Row extends TodayWireRow>(): LiveRowKeying<Row> {
  return { keyOf: todayRowKey, compare: compareTodayRows, inScope: () => true };
}

export function kstClock(instant: string): string {
  const time = Temporal.Instant.from(instant).toZonedDateTimeISO(SEOUL);
  return `${String(time.hour).padStart(2, '0')}:${String(time.minute).padStart(2, '0')}`;
}

interface RowViewBase {
  readonly kind: 'row';
  readonly key: string;
  readonly auctionId: string;
  readonly organizationId: string | null;
  readonly school: string;
  /**
   * 줄 머리의 품목 글이다. 줄 머리는 `학교 · 품목`이고(core9), 품목을 모르면 학교만 쓴다. 여러 품목은 넣을 공고와 같이 `육류 외 1`로 접는다
   * (eaT 원문은 `육류 , 가금류`).
   */
  readonly item: string | null;
  /** 접은 품목의 전문 `육류, 가금류`다. 접지 않았으면 null이다. 낭독 글이 쓴다. */
  readonly itemFull: string | null;
  /** 줄 머리 링크의 title `동천유치원 · 육류, 가금류`다(잘리거나 접힌 글의 전문). */
  readonly headTitle: string;
  /** 공고 이름 전문이다. 눈에는 쓰지 않고 같은 학교 줄을 낭독으로 가르는 데 쓴다. */
  readonly title: string | null;
  /** 같은 회차 묶음에서 바로 위 줄과 같은 학교다. 학교 이름 대신 `ㄴ 품목`만 보인다(core9, 결과·넣을 공고와 같은 꼴). */
  readonly sameAsAbove: boolean;
  /** `경남 창원시`. 번역되지 않은 축은 뺀다. 둘 다 없으면 `지역 모름`이다. */
  readonly region: string;
  /** `09:50 받음`. */
  readonly arrived: string;
  /** 마지막 회차에 들어와 10분이 안 된 줄이다. */
  readonly fresh: boolean;
}

export interface NoticeRowView extends RowViewBase {
  readonly lane: 'notices';
  readonly amount: string;
}

export interface ResultRowView extends RowViewBase {
  readonly lane: 'results';
  /** 낙찰 값(기초금액 대비 %, 소수 셋). 판정을 못 봤으면 `–`다. */
  readonly awarded: string;
  /** 낙찰 업체 실명. 낙찰 판정을 못 봤으면 `결과 모름`이다 — 유찰이라고 단정하지 않는다. */
  readonly winner: string;
  readonly participants: string | null;
  /** `10:00 개찰 · 10:05 받음`. 개찰 시각을 모르면 받은 시각만이다. */
  readonly times: string;
}

/** 회차 끝 줄 `07:02에 받은 17건 중 14건 더 보기`(화면은 회차라는 말을 쓰지 않고 받은 시각으로 묶음을 부른다). 누르면 그 회차의 다음 줄을 받는다. */
export interface RunMoreView {
  readonly kind: 'more';
  readonly key: string;
  readonly runId: string;
  readonly text: string;
  readonly loading: boolean;
}

export type TodayItem<View> = View | RunMoreView;

/** 펼친 회차의 상태다. 받은 줄과 더 받을 쪽 키, 받는 중인지를 든다. */
export interface RunExpansion<Row> {
  readonly rows: readonly Row[];
  readonly nextCursor: string | null;
  readonly loading: boolean;
}

export interface TodayListInput<Row extends TodayWireRow> {
  readonly rows: readonly Row[];
  readonly expansions: ReadonlyMap<string, RunExpansion<Row>>;
  /** 오늘 회차 띠의 마지막 회차 id다. 그 회차 줄만 10분 표시한다. */
  readonly latestRunId: string | null;
  /** 표지를 읽은 서버 시각. 없으면 아무 줄도 새 줄로 두지 않는다. */
  readonly asOf: string | null;
}

/** 원화 금액은 계약상 소수 둘(`.00`)을 싣는다. 원 아래는 없으므로 소수부만 떼고 보인다. */
function wholeWon(amount: string): string {
  return amount.replace(/\.0+$/, '');
}

function regionText(row: TodayWireRow): string {
  const parts = [row.region.sido?.label ?? null, row.region.sigungu?.label ?? null].filter(
    (part): part is string => part !== null
  );
  return parts.length === 0 ? '지역 모름' : parts.join(' ');
}

function isFresh(row: TodayWireRow, latestRunId: string | null, asOf: string | null): boolean {
  if (latestRunId === null || asOf === null || row.runId !== latestRunId) return false;
  const limit = Temporal.Instant.from(row.arrivedAt).add({ minutes: FRESH_MINUTES });
  return Temporal.Instant.compare(limit, Temporal.Instant.from(asOf)) > 0;
}

function baseOf(
  row: TodayWireRow,
  input: Pick<TodayListInput<TodayWireRow>, 'latestRunId' | 'asOf'>
) {
  const item = row.itemLabel === undefined || row.itemLabel === null ? null : summarizeItemLabel(row.itemLabel);
  const school = row.organization?.label ?? '기관 이름 모름';
  return {
    kind: 'row',
    key: todayRowKey(row),
    auctionId: row.auctionAttemptId,
    organizationId: row.organization?.organizationId ?? null,
    school,
    item: item?.text ?? null,
    itemFull: item?.full ?? null,
    headTitle: [school, item?.full ?? item?.text ?? null].filter((part) => part !== null).join(' · '),
    title: row.title,
    sameAsAbove: false,
    region: regionText(row),
    arrived: `${kstClock(row.arrivedAt)} 받음`,
    fresh: isFresh(row, input.latestRunId, input.asOf)
  } as const;
}

export function noticeRowView(
  row: IntakeTodayNoticeRow,
  input: Pick<TodayListInput<TodayWireRow>, 'latestRunId' | 'asOf'>
): NoticeRowView {
  return {
    ...baseOf(row, input),
    lane: 'notices',
    amount: row.baseAmount === null ? '–' : formatWon(wholeWon(row.baseAmount.amount))
  };
}

export function resultRowView(
  row: IntakeTodayResultRow,
  input: Pick<TodayListInput<TodayWireRow>, 'latestRunId' | 'asOf'>
): ResultRowView {
  const base = baseOf(row, input);
  return {
    ...base,
    lane: 'results',
    awarded: row.awardedBidRate === null ? '–' : formatValuePercent(row.awardedBidRate.value),
    // 낙찰 판정을 못 봤으면 결과 상태 정본 낱말 `결과 모름`(ui-words), 판정은 있는데 이름 관측만 없으면 `업체 이름 없음`이다.
    winner: row.winner === null ? '결과 모름' : (row.winner.label ?? '업체 이름 없음'),
    participants: row.listCount === null ? null : `참여 ${formatCount(row.listCount, '곳')}`,
    times: row.openedAt === null ? base.arrived : `${kstClock(row.openedAt)} 개찰 · ${base.arrived}`
  };
}

/**
 * 줄을 회차 묶음으로 모은다. 묶음 차례는 묶음 첫 줄(가장 늦게 받은 줄)의 차례다. 펼친 회차는 받은 줄을 더하고, 그 회차의 줄이 다
 * 보이지 않으면 끝에 `HH:MM에 받은 N건 중 M건 더 보기` 줄을 둔다. N은 서버의 `runRowCount`(시도 거름 안)다.
 */
export function presentTodayGroups<Row extends TodayWireRow, View>(
  input: TodayListInput<Row>,
  view: (row: Row) => View
): readonly LiveGroup<TodayItem<View>>[] {
  const byRun = new Map<string, Row[]>();
  for (const row of [...input.rows].toSorted(compareTodayRows)) {
    const runKey = row.runId ?? NO_RUN;
    const bucket = byRun.get(runKey) ?? [];
    bucket.push(row);
    byRun.set(runKey, bucket);
  }
  const groups: LiveGroup<TodayItem<View>>[] = [];
  for (const [runKey, preview] of byRun) {
    const expansion = runKey === NO_RUN ? undefined : input.expansions.get(runKey);
    const seen = new Set(preview.map(todayRowKey));
    const extra = (expansion?.rows ?? []).filter((row) => !seen.has(todayRowKey(row)));
    const rows = runKey === NO_RUN ? preview : [...preview, ...extra].toSorted(compareTodayRows);
    const total = Math.max(0, ...rows.map((row) => row.runRowCount));
    // 같은 학교가 이어지면 둘째 줄부터 학교 이름을 되풀이하지 않는다. 학교는 기관 id로 가른다 — 이름으로 가르지 않는다(AGENTS 2).
    const items: TodayItem<View>[] = rows.map((row, index) => {
      const shown = view(row);
      const above = rows[index - 1]?.organization?.organizationId;
      const same = above !== undefined && above === row.organization?.organizationId;
      return same ? { ...shown, sameAsAbove: true } : shown;
    });
    const left = total - rows.length;
    const more = runKey !== NO_RUN && left > 0 && expansion?.nextCursor !== null;
    if (more) {
      items.push({
        kind: 'more',
        key: `more:${runKey}`,
        runId: runKey,
        text: `${kstClock(rows[0]!.arrivedAt)}에 받은 ${formatCount(total)} 중 ${formatCount(left)} 더 보기`,
        loading: expansion?.loading ?? false
      });
    }
    groups.push({ key: runKey, hasHead: false, rows: items });
  }
  // 회차 기록이 없는 줄은 받은 시각과 무관하게 맨 아래 한 묶음이다 — 회차 묶음 사이에 끼면 앞뒤 회차의 줄로 읽힌다.
  return [
    ...groups.filter((group) => group.key !== NO_RUN),
    ...groups.filter((group) => group.key === NO_RUN)
  ];
}

/** 오늘 회차 띠의 마지막 회차다. 정리 회차는 줄 표시에 쓰지 않는다 — 아침 한 번 도는 회차라 "방금 들어옴"과 뜻이 다르다. */
export function latestRunIdOf(
  runs: readonly {
    readonly runId: string;
    readonly kind: 'poll' | 'reconcile';
    readonly endedAt: string;
  }[]
): string | null {
  let latest: { readonly runId: string; readonly endedAt: string } | null = null;
  for (const run of runs) {
    if (run.kind !== 'poll') continue;
    if (
      latest === null ||
      Temporal.Instant.compare(
        Temporal.Instant.from(run.endedAt),
        Temporal.Instant.from(latest.endedAt)
      ) > 0
    )
      latest = run;
  }
  return latest?.runId ?? null;
}
