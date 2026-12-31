/**
 * @module 책임: 주소의 값과 두 개찰일 목록에서 볼 지역과 앞뒤 화살표가 가는 날을 한꺼번에 정한다. 하루 본문을 받기 전에 답이 나와야 제목과 단추가
 * 먼저 바뀐다.
 */
import {
  CROWDED_DAY,
  homeSido,
  shownSido,
  type AreaChoice,
  type DayCounts,
  type SidoCount
} from './area-rules';
import type { DayWho } from './day-view';
import { neighborDay, type OpeningDate } from './opening-dates';

export interface DatesView {
  /** 목록의 첫날이다. */
  readonly from: string;
  readonly days: readonly OpeningDate[];
  readonly sidos: readonly SidoName[];
}
export interface SidoName {
  readonly id: string;
  readonly name: string;
}

export interface DayChoice {
  readonly day: string;
  /** null은 전국이다. */
  readonly sido: string | null;
  /** 지역 단추의 가운데 자리에 서는 내 시도다. */
  readonly homeSido: string | null;
  /** 공고가 많은 날에는 고른 시도의 본문만 받는다. */
  readonly readSido: string | null;
  readonly previousDay: string | null;
  readonly nextDay: string | null;
}

/** 지역을 정할 때 본 두 목록이다. 보는 동안 목록을 다시 읽어도 고르지 않은 지역이 저절로 바뀌지 않게, 날이나 사업장을 바꿀 때만 새로 잡는다. */
export interface AreaBasis {
  readonly days: readonly DayCounts[];
  readonly myDays: readonly DayCounts[];
}

export function chooseDay(
  {
    area: asked,
    near,
    who
  }: {
    readonly area: AreaChoice;
    /** 링크로 연 공고의 시도다. 공고가 많은 날이면 내 시도 대신 이 시도로 연다. */
    readonly near: string | null;
    readonly who: DayWho;
  },
  {
    day,
    today,
    dates: { days, sidos },
    myDays,
    basis
  }: {
    readonly day: string;
    readonly today: string;
    readonly dates: DatesView;
    readonly myDays: readonly DayCounts[];
    readonly basis: AreaBasis;
  }
): DayChoice {
  const total = basis.days.find((entry) => entry.day === day)?.total ?? 0;
  const home = homeSido(day, basis.days, basis.myDays);
  // 목록에 없는 id는 고르지 않은 것으로 본다.
  const isListed = (sido: string | null) => sidos.some(({ id }) => id === sido);
  const area = asked === 'all' || isListed(asked) ? asked : null;
  const sido = shownSido(area, total, isListed(near) ? near : home);
  // 직접 고르지 않은 지역은 날마다 다시 정하므로, 옆 날은 전국에서 찾는다.
  const beside = { sido: area === null || area === 'all' ? null : area, today };
  const scope = who === 'mine' ? myDays : days;
  return {
    day,
    sido,
    homeSido: home,
    readSido: total > CROWDED_DAY ? sido : null,
    previousDay: neighborDay(day, -1, scope, beside),
    nextDay: neighborDay(day, 1, scope, beside)
  };
}

/** 지역 단추 하나의 이름과 그날 공고 수다. */
export interface AreaCount extends SidoName {
  readonly count: number;
}

export function areaCounts(
  sidos: readonly SidoName[],
  bySido: readonly SidoCount[]
): readonly AreaCount[] {
  const counts = new Map(bySido.map(({ sidoCodeValueId, count }) => [sidoCodeValueId, count]));
  return sidos.map((sido) => ({ ...sido, count: counts.get(sido.id) ?? 0 }));
}
