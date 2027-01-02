/**
 * @module 책임: `최근 1년` 칸이 보일 두 건수(내 낙찰, eatbid 값의 낙찰)와 달마다의 건수를 서버의 기간 집계에서 고르는 규칙을 소유한다(PDR-0047
 * 결정 4). 세는 규칙은 서버 집계가 갖고 여기서 다시 세지 않는다. 두 건수는 사이트 홈·공고 상세처럼 견준 공고에서 센 것이다(#1707).
 */
import type { PanelRecentYearWire } from '@eatbid/contracts/api/v1/me';

import type { PanelNoticeFact } from './server-facts';

export interface YearMonth {
  /** `12월`이다. */
  readonly label: string;
  /** 견줄 수 있는 공고가 없는 달이면 두 수 모두 null이다. 0건과 다르다. */
  readonly mine: number | null;
  readonly ours: number | null;
}

/** `unlinked`는 이 사업장의 투찰 기록을 아직 찾지 못한 것이다. 0건이라고 하면 낙찰하지 못했다는 말이 된다(AGENTS 3). */
export type RecentYear =
  | { readonly state: 'pending' }
  | { readonly state: 'unlinked' }
  /** `compared`는 두 건수를 센 공고 수다. 0이면 두 건수는 null이다. */
  | { readonly state: 'known'; readonly mine: number | null; readonly ours: number | null; readonly compared: number; readonly months: readonly YearMonth[] };

type Figures = PanelRecentYearWire['total']['figures'];

/** 한 기간의 견준 공고 수와 두 건수다. */
function pairOf({ replay }: Figures, mine: number) {
  return replay.kind === 'counted' ? { compared: replay.compared, mine, ours: replay.won } : { compared: 0, mine: null, ours: null };
}

/** 이 공고 기록에 실려 온 최근 1년이다. 패널이 사업장마다 한 번만 물으므로 묻지 않은 응답에는 없다. */
export function recentYearIn(fact: PanelNoticeFact | undefined): PanelRecentYearWire | undefined {
  return fact?.kind === 'answered' && 'recentYear' in fact.response ? fact.response.recentYear : undefined;
}

/** `kept`는 이 사업장으로 앞서 받은 것이다. 옛 서버이거나 읽지 못했으면 null이고 칸을 두지 않는다. 견준 공고의 내 낙찰이 없는 응답도 같다. */
export function recentYear(fact: PanelNoticeFact | undefined, kept: PanelRecentYearWire | undefined): RecentYear | null {
  const wire = recentYearIn(fact) ?? kept;
  if (wire === undefined) return fact === undefined ? { state: 'pending' } : null;
  if (!wire.linked) return { state: 'unlinked' };
  const { comparedWon } = wire;
  if (comparedWon === undefined) return null;
  const wonIn = new Map(comparedWon.months.map(({ month, won }) => [month, won]));
  const { compared, mine, ours } = pairOf(wire.total.figures, comparedWon.total);
  return {
    state: 'known',
    mine,
    ours,
    compared,
    months: wire.months.map(({ month, figures }) => {
      const pair = pairOf(figures, wonIn.get(month) ?? 0);
      return { label: `${Number(month.slice(5))}월`, mine: pair.mine, ours: pair.ours };
    }),
  };
}
