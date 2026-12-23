/**
 * @module 책임: 전국 개찰 수 응답을 `오늘 전국 개찰` 칸의 갈래와 시도 줄로 바꾼다. 수는 서버가 센 것을 그대로 쓰고, 오늘 개찰이 없으면 다음 개찰일을 이름으로
 * 부른다. 지역은 학교가 있는 공고지역 시도다(참가제한지역이 아니다, AGENTS 6).
 */
import type { IntakeOpeningsV1Response } from '@/api/intake';

import { comingDayName, kstDayOf } from '@/app/(workspace)/home/_utils/national-days';
import { withJosa } from '@/shared/lib/josa';

import { OPENINGS_TILE } from './tile';

/** 칠 단계다. 5가 가장 짙다. */
export type FillStep = 1 | 2 | 3 | 4 | 5;

export interface SidoCount {
  /** 공고지역 시도 코드의 code value id다. 결과 목록을 거를 때 그대로 쓴다. */
  readonly id: string;
  readonly name: string;
  readonly count: number;
  readonly shapeKeys: readonly string[];
  /** 가장 많은 시도를 1로 본 비율이다. */
  readonly share: number;
  readonly step: FillStep;
}

export interface OpeningDay {
  readonly kind: 'day';
  /** `오늘`, `내일`, `월요일`이다. */
  readonly dayName: string;
  readonly today: boolean;
  readonly total: number;
  /** 많은 시도부터다. */
  readonly sidos: readonly SidoCount[];
  /** 지역을 읽지 못한 공고 수다. 지도에는 놓을 수 없어 글로 말한다. */
  readonly unknownRegionCount: number;
}

/** 두 주 안에 잡힌 개찰이 없으면 `none`이다. */
export type OpeningsView = { readonly kind: 'none' } | OpeningDay;

/** 단계의 아래 끝이다(가장 많은 시도 대비). 시안의 450·300·150·50건을 그날 최다 669건의 비율로 옮겼다 — 비수기에도 지도가 한 색이 되지 않는다. */
const STEP_FLOOR = [
  [0.67, 5],
  [0.45, 4],
  [0.22, 3],
  [0.07, 2]
] as const;

function stepOf(share: number): FillStep {
  return STEP_FLOOR.find(([floor]) => share > floor)?.[1] ?? 1;
}

export function openingsView(response: IntakeOpeningsV1Response): OpeningsView {
  if (response.kind === 'none') return { kind: 'none' };
  const { day, today, total, bySido, meta } = response;
  const most = Math.max(1, ...bySido.sidos.map(({ count }) => count));
  return {
    kind: 'day',
    dayName: comingDayName(day, kstDayOf(meta.asOf)),
    today,
    total,
    sidos: bySido.sidos.map(({ sido, shapeKeys, count }) => ({
      id: sido.codeValueId,
      name: sido.label ?? '지역 모름',
      count,
      shapeKeys,
      share: count / most,
      step: stepOf(count / most)
    })),
    unknownRegionCount: bySido.unknownRegionCount
  };
}

/** 칸 제목이다. 읽는 동안과 개찰이 없는 때는 오늘로 부른다. */
export function openingsTitle(view: OpeningsView | null): string {
  return view?.kind === 'day' ? `${view.dayName} 전국 개찰` : OPENINGS_TILE.title;
}

const TOP_SIDOS = 5;

/** 지도 옆 목록에 드는 많은 시도 다섯이다. `picked`가 다섯 밖이면 마지막 줄에 선다 — 이름표가 없는 작은 지도에서는 이 목록만 건수를 말한다. */
export function topSidos(
  sidos: readonly SidoCount[],
  picked: string | null = null
): readonly SidoCount[] {
  const at = sidos.findIndex(({ id }) => id === picked);
  return at < TOP_SIDOS
    ? sidos.slice(0, TOP_SIDOS)
    : [...sidos.slice(0, TOP_SIDOS - 1), ...sidos.slice(at, at + 1)];
}

/** 고르는 지도의 안내다. 지역을 고르면 누르는 일이 달라져 글도 바뀐다. `picked`는 고른 지역 이름이다. */
export function mapHint(picked: string | null): string {
  return picked === null
    ? '지역을 누르면 그 지역 결과만 나와요'
    : `${withJosa(picked, '을/를')} 다시 누르면 전국 결과가 나와요`;
}
