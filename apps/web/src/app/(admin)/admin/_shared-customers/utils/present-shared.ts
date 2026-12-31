/**
 * @module 책임: 함께 넣은 고객(admin-ia README §5.2)을 할 일 새 고객 줄의 `내용`과 고객 화면 사업장 줄의 상대 한 줄로 옮긴다(#707).
 *
 * 상대 쪽 비율을 대상 쪽보다 앞에 둔다 — 이득을 잃는 쪽은 이미 돈을 내는 상대 고객이라 그 비율이 판단의 주 재료다. 셀 수 없음은 0건과 다른
 * 말로 쓴다. 쪽마다 센 기준이 다를 수 있어 낱말(투찰·공고)도 쪽마다 고른다.
 */
import type {
  OperatorSharedBasis,
  OperatorSharedCounterpart,
  OperatorSharedStanding,
  OperatorSharedSummary,
  OperatorSharedUncountable
} from '@/api/operator';
import { formatCount } from '@/shared/lib/number-format';

export const STANDING_TEXT: Readonly<Record<OperatorSharedStanding, string>> = {
  active: '이용 중',
  ended: '만료됨',
  new: '새 고객'
};

export const UNCOUNTABLE_TARGET_TEXT = '넣을 지역을 정하면 볼 수 있어요';
export const NO_COUNTERPART_TEXT = '함께 넣은 고객이 없어요';
export const BY_AREA_TEXT = '넣을 지역 기준';
/** 공고 집합이 없는 상대다. `셀 수 없는`은 `셀 수 없이 많은`으로 들려 할 일을 말하는 꼴로 쓴다. */
export const UNCOUNTABLE_COUNTERPART_TEXT = '넣을 지역을 정하지 않은 고객';

/** 0건이 아닌데 반올림이 0이면 `1% 미만`이다. 0%로 쓰면 겹침이 없다고 읽힌다. */
export function percentText(part: number, whole: number): string {
  const percent = Math.round((part / whole) * 100);
  return percent === 0 && part > 0 ? '1% 미만' : `${percent}%`;
}

/**
 * 고객 이름은 운영자가 붙인 이름, 없으면 사업장 상호, 그것도 없으면 `고객 5`다 — 이름 없는 고객을 `이름 없음`으로 쓰면 두 상대가 같은 줄로
 * 읽히고 `이름 없음 41건`처럼 말이 깨진다.
 */
export function customerName(customer: OperatorSharedUncountable['customer']): string {
  const { name, workspaceId } = customer;
  switch (name.kind) {
    case 'operator':
      return name.text;
    case 'business':
      return name.label;
    case 'unnamed':
      return `고객 ${workspaceId}`;
  }
}

/** 상대 이름은 그 사업장의 eaT 상호가 먼저다. 겹친 것은 고객이 아니라 그 사업장이기 때문이다. */
export function counterpartName(counterpart: OperatorSharedCounterpart): string {
  return counterpart.label ?? customerName(counterpart.customer);
}

/**
 * 넣을 지역으로 센 쪽은 투찰이 아니라 그 지역 공고다. 같은 말(`투찰`)로 쓰면 지역 공고 수를 투찰 수로 읽고, `공고`만 쓰면 그 사업장이 낸
 * 공고처럼 들린다. 낱말이 기준을 말하므로 `넣을 지역 기준` 꼬리를 따로 달지 않는다.
 */
export function basisNoun(basis: OperatorSharedBasis): string {
  return basis === 'bids' ? '투찰' : '넣을 지역 공고';
}

/** 한쪽이라도 넣을 지역으로 셌으면 실제로 함께 넣은 것이 아니라 겹친 것이다. `함께 넣은`이라 쓰면 넣지 않은 쪽을 넣었다고 말한다. */
export function anyByArea(counterpart: OperatorSharedCounterpart): boolean {
  return counterpart.ownBasis === 'areas' || counterpart.counterpartBasis === 'areas';
}

/**
 * 할 일 새 고객 줄 `내용`의 함께 넣은 고객 조각이다. `여우비축산(이용 중) 투찰 60건 중 41건(68%)을 이 고객과 함께 넣음 · 다른 고객 1곳`.
 * 수는 상대 쪽 분모로 쓴다 — 이득을 잃는 쪽이 상대다. 넣을 지역으로 센 쌍의 꼴은 `topSummary`가 정한다.
 * 셀 게 없으면 null이다(줄표는 부르는 쪽).
 */
export function sharedSummaryText(summary: OperatorSharedSummary): string | null {
  if (summary.state === 'uncountable') return UNCOUNTABLE_TARGET_TEXT;
  const parts: string[] = [];
  const { top } = summary;
  if (top !== null) {
    parts.push(topSummary(top));
    if (summary.otherCount > 0) parts.push(`다른 고객 ${summary.otherCount}곳`);
  }
  if (summary.uncountableCount > 0)
    parts.push(`${UNCOUNTABLE_COUNTERPART_TEXT} ${summary.uncountableCount}곳`);
  return parts.length === 0 ? null : parts.join(' · ');
}

/**
 * 가장 많이 겹친 상대 한 조각이다. 한쪽이라도 넣을 지역으로 셌으면 `함께 넣음`이라 쓰지 않는다 — 넣지 않은 쪽을 넣었다고 말한다.
 * `넣을 지역`에는 누가 넣을 지역인지 주어를 붙인다. `이 고객 넣을 지역`은 "이 고객을 넣을 지역"으로 들린다. 상태 괄호(`이용 중`·`새 고객`·
 * `만료됨`)는 모두 받침으로 끝나 조사 `이`를 고정해 쓸 수 있다. 비율 뒤 조사는 `)` 앞 `%`를 따라 `은`·`을`로 고정한다(`이 이`로 더듬지 않게). 두 쪽 다 지역이면 공고가 지역과
 * 겹친다고 쓰지 않고 그 지역에도 해당한다고 쓴다.
 */
function topSummary(top: OperatorSharedCounterpart): string {
  const who = `${counterpartName(top)}(${STANDING_TEXT[top.customer.standing]})`;
  const count = `${formatCount(top.counterpartAttemptCount)} 중 ${formatCount(top.sharedCount)}(${percentText(top.sharedCount, top.counterpartAttemptCount)})`;
  if (top.counterpartBasis === 'areas') {
    const theirs = `${who}이 넣을 지역의 공고 ${count}`;
    return top.ownBasis === 'areas'
      ? `${theirs}은 이 고객이 넣을 지역에도 해당함`
      : `${theirs}에 이 고객이 넣음`;
  }
  return top.ownBasis === 'areas'
    ? `${who} 투찰 ${count}은 이 고객이 넣을 지역의 공고`
    : `${who} 투찰 ${count}을 이 고객과 함께 넣음`;
}

/** `투찰 24건 중 21건(88%)`. 건수와 비율을 함께 쓴다 — `24건 중 88%`는 읽다가 멈춘다. */
export function shareCount(basis: OperatorSharedBasis, whole: number, part: number): string {
  return `${basisNoun(basis)} ${formatCount(whole)} 중 ${formatCount(part)}(${percentText(part, whole)})`;
}

export interface CounterpartLine {
  readonly name: string;
  readonly standing: string;
  /** 누르면 함께 넣은(넣을 지역이면 겹치는) 공고 목록이 열리는 글이다. */
  readonly shared: string;
  /** 상대 쪽 비율 `여우비축산 투찰 60건 중 41건(68%)`. */
  readonly theirShare: string;
  /** 이 사업장 쪽 비율 `해들푸드 투찰 212건 중 41건(19%)`. 두 칸이 같은 꼴이라 짝으로 읽힌다. */
  readonly ownShare: string;
  readonly last: string;
  /** 한쪽이라도 넣을 지역으로 셌는지다. 공고 창 제목이 목록을 읽기 전부터 맞는 말을 쓰게 건넨다. */
  readonly byArea: boolean;
}

function dayText(on: string, todayYear: number): string {
  const [year, month, day] = on.split('-');
  return Number(year) === todayYear ? `${month}-${day}` : on;
}

/** 고객 화면 사업장 줄 아래 상대 한 줄이다(README §5.2 `한 줄 꼴`). 칸마다 한 사실이라 줄끼리 위아래로 견준다. */
export function counterpartLine(
  counterpart: OperatorSharedCounterpart,
  businessName: string,
  todayYear: number
): CounterpartLine {
  return {
    name: counterpartName(counterpart),
    standing: STANDING_TEXT[counterpart.customer.standing],
    shared: `${anyByArea(counterpart) ? '겹치는' : '함께 넣은'} 공고 ${formatCount(counterpart.sharedCount)}`,
    theirShare: `${counterpartName(counterpart)} ${shareCount(counterpart.counterpartBasis, counterpart.counterpartAttemptCount, counterpart.sharedCount)}`,
    ownShare: `${businessName} ${shareCount(counterpart.ownBasis, counterpart.ownAttemptCount, counterpart.sharedCount)}`,
    last: `${anyByArea(counterpart) ? '최근 겹친 날' : '최근 함께 넣은 날'} ${dayText(counterpart.lastSharedOn, todayYear)}`,
    byArea: anyByArea(counterpart)
  };
}

/** 셀 수 없는 상대 한 곳이다. `한빛식자재(새 고객)`. */
export function uncountableText(uncountable: OperatorSharedUncountable): string {
  return `${customerName(uncountable.customer)}(${STANDING_TEXT[uncountable.customer.standing]})`;
}

/** `2026-01~2026-12`다. 숫자 옆에 기간을 둔다(AGENTS 7). */
export function windowText(window: {
  readonly fromMonth: string;
  readonly throughMonth: string;
}): string {
  return `${window.fromMonth}~${window.throughMonth}`;
}
