/**
 * @module 책임: 휴대폰에서 맨 위 파란 칸이 설 높이를 사업장 수와 단계로 정한다. 판의 칸은 내용으로 높이를 늘리지 않으므로, 자료를 읽은 서버가 첫 그림부터 맞는 높이를 준다.
 * 사업장 칸의 줄 높이는 `business-cells.css`와 같다.
 */
import type { MyAuctionOutcomeV1Response } from '@eatbid/contracts/api/v1/me';

import type { PhoneSize } from '@/shared/ui/expand-board/board-layout';

import { isFew, MOST_CELLS, standsInCells } from './business-cells';
import { hasOwnValue, receivedOf } from './eatbid-value';
import { stageOf, type AuctionStage } from './stage';

/** 안쪽 여백, 첫 자리, 가름선이다. */
const LEAD = 8.25;
/** 받은 추천이 첫 자리의 셋째 줄까지 쓴다. `notice-strip.css`의 줄 높이와 같다. */
const RECEIVED_LINE = 1.3125;
const VALUE = 9.375;
const PLOT = 10.125;
const STEPS = 6.125;
const CELLS_HEAD = 3.25;
const FEW_CELLS = { height: 5.5, gap: 0.5 } as const;
const MANY_CELLS = { height: 3.5, gap: 0.375 } as const;

export interface StripFacts {
  /** 단계를 아직 모르면 null이다. */
  readonly stage: AuctionStage | null;
  readonly count: number;
  /** 넣은 값이나 마감 전에 받은 추천이 있는 사업장이 있다. */
  readonly hasValues: boolean;
  readonly hasRebid: boolean;
  /** 명단이 나온 이 공고에 넣지 않고 추천만 받은 사업장이 있다. */
  readonly hasReceived: boolean;
}

function gridHeight(count: number): number {
  const rows = isFew(count) ? count : Math.ceil(Math.min(count, MOST_CELLS) / 2);
  const { height, gap } = isFew(count) ? FEW_CELLS : MANY_CELLS;
  return rows * height + Math.max(0, rows - 1) * gap;
}

/** 둘째 자리다. 명단이 나오면 그림, 유찰되면 재공고, 그 전에는 고른 사업장의 값이 선다. */
function middleHeight({ stage, count, hasRebid }: StripFacts): number {
  switch (stage) {
    case 'opened':
      return PLOT;
    case 'failed':
      return hasRebid ? VALUE : 0;
    default:
      return count === 0 ? 0 : VALUE;
  }
}

function sideHeight(facts: StripFacts): number {
  if (standsInCells(facts)) return CELLS_HEAD + gridHeight(facts.count);
  return facts.stage === 'opened' ? 0 : STEPS;
}

export function stripHeight(facts: StripFacts): PhoneSize {
  const lead = LEAD + (facts.stage === 'opened' && facts.hasReceived ? RECEIVED_LINE : 0);
  return `${lead + middleHeight(facts) + sideHeight(facts)}rem`;
}

/** 사업장 수를 모르는 동안에는 두 줄을 다 채운 열 곳의 높이다. */
export const UNREAD_STRIP = stripHeight({
  stage: null,
  count: MOST_CELLS,
  hasValues: false,
  hasRebid: false,
  hasReceived: false
});

export function stripFacts(input: {
  readonly outcome: MyAuctionOutcomeV1Response | null;
  readonly count: number;
  readonly hasRebid: boolean;
}): StripFacts {
  const { outcome, count, hasRebid } = input;
  return {
    stage: outcome === null ? null : stageOf(outcome),
    count,
    hasValues: outcome?.state === 'opened' && outcome.rows.some(hasOwnValue),
    hasRebid,
    hasReceived:
      outcome?.state === 'opened' &&
      outcome.rows.some(({ businessId }) => receivedOf(outcome, businessId) !== null)
  };
}
