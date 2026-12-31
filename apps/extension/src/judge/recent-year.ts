/**
 * @module 책임: `최근 1년` 칸이 보일 두 건수(내 낙찰, eatbid 값의 낙찰)와 달마다의 건수를 서버의 기간 집계에서 고르는 규칙을 소유한다(PDR-0047
 * 결정 4). 세는 규칙은 결과 화면과 같은 서버 집계가 갖고 여기서 다시 세지 않는다.
 */
import type { PanelRecentYearWire } from '@eatbid/contracts/api/v1/me';

import type { PanelNoticeFact } from './server-facts';

export interface YearMonth {
  /** `12월`이다. */
  readonly label: string;
  readonly mine: number;
  /** 견줄 수 있는 공고가 없는 달이면 null이다. 0건과 다르다. */
  readonly ours: number | null;
}

/** `unlinked`는 이 사업장의 투찰 기록을 아직 찾지 못한 것이다. 0건이라고 하면 낙찰하지 못했다는 말이 된다(AGENTS 3). */
export type RecentYear =
  | { readonly state: 'pending' }
  | { readonly state: 'unlinked' }
  | { readonly state: 'known'; readonly mine: number; readonly ours: number | null; readonly months: readonly YearMonth[] };

type Figures = PanelRecentYearWire['total']['figures'];

const oursOf = ({ replay }: Figures): number | null => (replay.kind === 'counted' ? replay.won : null);

/** 이 공고 기록에 실려 온 최근 1년이다. 패널이 사업장마다 한 번만 물으므로 묻지 않은 응답에는 없다. */
export function recentYearIn(fact: PanelNoticeFact | undefined): PanelRecentYearWire | undefined {
  return fact?.kind === 'answered' && 'recentYear' in fact.response ? fact.response.recentYear : undefined;
}

/** `kept`는 이 사업장으로 앞서 받은 것이다. 옛 서버이거나 읽지 못했으면 null이고 칸을 두지 않는다. */
export function recentYear(fact: PanelNoticeFact | undefined, kept: PanelRecentYearWire | undefined): RecentYear | null {
  const wire = recentYearIn(fact) ?? kept;
  if (wire === undefined) return fact === undefined ? { state: 'pending' } : null;
  if (!wire.linked) return { state: 'unlinked' };
  return {
    state: 'known',
    mine: wire.total.figures.won,
    ours: oursOf(wire.total.figures),
    months: wire.months.map(({ month, figures }) => ({ label: `${Number(month.slice(5))}월`, mine: figures.won, ours: oursOf(figures) })),
  };
}
