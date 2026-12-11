/**
 * @module 책임: 함께 넣은 고객(admin-ia README §5.2)을 할 일 새 고객 줄의 `내용`과 고객 화면 사업장 줄의 상대 한 줄로 옮긴다(#707).
 *
 * 상대 쪽 비율을 대상 쪽보다 앞에 둔다 — 이득을 잃는 쪽은 이미 돈을 내는 상대 고객이라 그 비율이 판단의 주 재료다. 셀 수 없음은 0건과 다른
 * 말로 쓴다.
 */
import type {
  OperatorSharedCounterpart,
  OperatorSharedStanding,
  OperatorSharedSummary
} from '@/api/operator';

export const STANDING_TEXT: Readonly<Record<OperatorSharedStanding, string>> = {
  active: '이용 중',
  ended: '만료됨',
  new: '새 고객'
};

export const UNCOUNTABLE_TARGET_TEXT = '지역 정해야 셀 수 있음';
export const BY_AREA_TEXT = '넣을 지역 기준';

/** 0건이 아닌데 반올림이 0이면 `1% 미만`이다. 0%로 쓰면 겹침이 없다고 읽힌다. */
export function percentText(part: number, whole: number): string {
  const percent = Math.round((part / whole) * 100);
  return percent === 0 && part > 0 ? '1% 미만' : `${percent}%`;
}

/**
 * 상대 이름은 eaT 상호가 먼저다. 상호가 없으면 운영자가 붙인 고객 이름, 그것도 없으면 `고객 5`다 — 이름 없는 고객을 `이름 없음`으로 쓰면
 * 두 상대가 같은 줄로 읽히고 `이름 없음 41건`처럼 말이 깨진다.
 */
export function counterpartName(counterpart: OperatorSharedCounterpart): string {
  if (counterpart.label !== null) return counterpart.label;
  const { name, workspaceId } = counterpart.customer;
  switch (name.kind) {
    case 'operator':
      return name.text;
    case 'business':
      return name.label;
    case 'unnamed':
      return `고객 ${workspaceId}`;
  }
}

/** 넣을 지역으로 센 쪽은 투찰이 아니라 그 지역 공고다. 같은 말(`투찰`)로 쓰면 지역 공고 수를 투찰 수로 읽는다. */
function sideNoun(counterpart: OperatorSharedCounterpart): string {
  return counterpart.byArea ? '공고' : '투찰';
}

/**
 * 할 일 새 고객 줄 `내용`의 함께 넣은 고객 조각이다. `오뚜기축산 41건 · 오뚜기축산 투찰의 68% 외 1곳`. 셀 게 없으면 null이다(줄표는 부르는 쪽).
 */
export function sharedSummaryText(summary: OperatorSharedSummary): string | null {
  if (summary.state === 'uncountable') return UNCOUNTABLE_TARGET_TEXT;
  const parts: string[] = [];
  const { top } = summary;
  if (top !== null) {
    const name = counterpartName(top);
    const others = summary.otherCount > 0 ? ` 외 ${summary.otherCount}곳` : '';
    parts.push(
      `${name} ${top.sharedCount}건`,
      `${name} ${sideNoun(top)}의 ${percentText(top.sharedCount, top.counterpartAttemptCount)}${others}`
    );
    if (top.byArea) parts.push(BY_AREA_TEXT);
  }
  if (summary.uncountableCount > 0) parts.push(`셀 수 없음 ${summary.uncountableCount}곳`);
  return parts.length === 0 ? null : parts.join(' · ');
}

export interface CounterpartLine {
  readonly name: string;
  readonly standing: string;
  /** 누르면 함께 넣은 공고 목록이 열리는 글이다. */
  readonly shared: string;
  /** `오뚜기축산 투찰 60건의 68% · 이 업체 212건의 19% · 마지막 12-08`에 기준이 붙는다. */
  readonly detail: string;
}

function dayText(on: string, todayYear: number): string {
  const [year, month, day] = on.split('-');
  return Number(year) === todayYear ? `${month}-${day}` : on;
}

/** 고객 화면 사업장 줄 아래 상대 한 줄이다(README §5.2 `한 줄 꼴`). */
export function counterpartLine(
  counterpart: OperatorSharedCounterpart,
  todayYear: number
): CounterpartLine {
  const name = counterpartName(counterpart);
  const detail = [
    `${name} ${sideNoun(counterpart)} ${counterpart.counterpartAttemptCount}건의 ${percentText(counterpart.sharedCount, counterpart.counterpartAttemptCount)}`,
    `이 업체 ${counterpart.ownAttemptCount}건의 ${percentText(counterpart.sharedCount, counterpart.ownAttemptCount)}`,
    `마지막 ${dayText(counterpart.lastSharedOn, todayYear)}`,
    ...(counterpart.byArea ? [BY_AREA_TEXT] : [])
  ].join(' · ');
  return {
    name,
    standing: STANDING_TEXT[counterpart.customer.standing],
    shared: `함께 ${counterpart.sharedCount}건`,
    detail
  };
}

/** `2026-01~2026-12`다. 숫자 옆에 기간을 둔다(AGENTS 7). */
export function windowText(window: {
  readonly fromMonth: string;
  readonly throughMonth: string;
}): string {
  return `${window.fromMonth}~${window.throughMonth}`;
}
