/**
 * @module 책임: 운영자가 둘러보는 업체의 다시 계산한 성적 칸(#444, #1041)을 확인 대상 상태와 재생 성적 응답에서 그 칸의 갈래 하나로 고른다.
 * 성적 판의 숫자 꼴은 `present-check-card.ts`가 만든다.
 */
import {
  operatorValueCheckV1Operations,
  type ValueCheckScoreV1Response,
  type ValueCheckTarget
} from '@eatbid/contracts/api/v1/operator';

import type { Temporal } from '@eatbid/domain';

import { neededPeriod, type CheckPeriod, type CheckRange } from './check-range';
import { kstText, presentCheckCard, type CheckCard } from './present-check-card';

export type { CheckCard, CheckCell, CheckModelLine, CheckMonthRow } from './present-check-card';

/** 넣기 명령의 까닭 칸에 적는 글이다. 운영자가 어디서 넣었는지 기록에 남긴다. */
export const CHECK_REASON = '업체 성적 화면에서 계산';

export type FirmCheck =
  /** 확인 대상 목록을 읽지 못했다. 성적 판은 그대로 선다. */
  | { readonly kind: 'unavailable' }
  /** 관측한 사업자번호가 없거나 검증번호가 맞지 않아 넣을 수 없다. */
  | { readonly kind: 'no-number' }
  | { readonly kind: 'not-checked'; readonly businessNumber: string }
  | { readonly kind: 'waiting'; readonly startedText: string | null }
  | { readonly kind: 'failed'; readonly targetId: string; readonly businessNumber: string | null }
  /** 계산은 끝났는데 성적을 읽지 못했다. */
  | { readonly kind: 'score-unavailable' }
  /**
   * 계산은 끝났는데 견줄 숫자가 없다. `not-published`는 활성 성적에 아직 그 업체 줄이 없고, `no-auctions`는 지난 12달 넣은 공고가
   * 없으며, `no-value`는 공고는 있는데 어느 모델도 값을 내지 못했다. 까닭마다 할 일이 달라 한 문장으로 뭉치지 않는다.
   */
  | {
      readonly kind: 'empty';
      readonly reason: 'not-published' | 'no-auctions' | 'no-value';
      readonly targetId: string;
      readonly businessNumber: string | null;
    }
  /**
   * 고른 범위의 앞 달까지 계산한 성적이 없다(#1041). 1년 성적만 있는데 3년을 골랐을 때다. `period`년으로 다시 넣어야 그 범위가 선다.
   */
  | {
      readonly kind: 'gap';
      readonly targetId: string;
      readonly businessNumber: string | null;
      readonly period: CheckPeriod;
    }
  | {
      readonly kind: 'scored';
      readonly targetId: string;
      readonly businessNumber: string | null;
      readonly card: CheckCard;
      /** 다시 계산할 때 넣을 기간이다. 고른 범위를 담는 가장 짧은 기간이라, 3년을 보다가 다시 계산해도 1년으로 줄지 않는다. */
      readonly period: CheckPeriod;
    };

/** 관측 번호가 넣기 명령을 통과할 때만 그 번호를 돌려준다. 관측 번호는 검증번호를 보지 않고 오기 때문이다. */
export function addableNumber(businessNumber: string | null): string | null {
  if (businessNumber === null) return null;
  const parsed = operatorValueCheckV1Operations.addValueCheckTarget.bodySchema.safeParse({
    businessNumber,
    reason: CHECK_REASON
  });
  return parsed.success ? businessNumber : null;
}

export interface FirmCheckInput {
  readonly supplierPartyId: string;
  /** 업체 장부가 관측한 사업자번호(열 자리 숫자)다. */
  readonly businessNumber: string | null;
  readonly listTargets: () => Promise<{ readonly targets: readonly ValueCheckTarget[] }>;
  readonly readScore: (
    valueCheckTargetId: string,
    range?: { readonly from: string; readonly to: string }
  ) => Promise<ValueCheckScoreV1Response>;
  /** 볼 개찰 달 범위다. 지난 1년이면 서버에 범위를 보내지 않는다. */
  readonly range: CheckRange;
  readonly current: Temporal.PlainYearMonth;
}

/**
 * 확인 대상 목록에서 이 업체 줄을 찾아 상태대로 칸을 고른다. 목록·성적 읽기가 실패해도 던지지 않는다 — 이 칸은 업체 장부로 선 성적 판의
 * 덧붙임이라 판 전체를 실패로 만들지 않는다.
 */
export async function loadFirmCheck(input: FirmCheckInput): Promise<FirmCheck> {
  const listed = await input.listTargets().catch(() => null);
  if (listed === null) return { kind: 'unavailable' };
  const number = addableNumber(input.businessNumber);
  const target = listed.targets.find(
    (candidate) => candidate.firm.supplierPartyId === input.supplierPartyId
  );
  if (target === undefined)
    return number === null
      ? { kind: 'no-number' }
      : { kind: 'not-checked', businessNumber: number };
  const targetId = target.valueCheckTargetId;
  switch (target.status.kind) {
    case 'pending':
      return { kind: 'waiting', startedText: null };
    case 'computing':
      return { kind: 'waiting', startedText: kstText(target.status.startedAt) };
    case 'failed':
      return { kind: 'failed', targetId, businessNumber: number };
    case 'done': {
      const { range } = input;
      const read = await input
        .readScore(targetId, range.isDefault ? undefined : { from: range.from, to: range.to })
        .catch(() => null);
      if (read === null) return { kind: 'score-unavailable' };
      if (read.score.kind === 'none')
        return { kind: 'empty', reason: 'not-published', targetId, businessNumber: number };
      // 모델별 줄은 include로 요청했다. 없으면 옛 server가 답한 것이라 판을 짓지 못한다 — 한 줄로 접은 옛 숫자를 모델 판처럼 그리지 않는다.
      const { models } = read.score;
      if (models === undefined) return { kind: 'score-unavailable' };
      // 재생은 그 기간의 모든 달에 줄을 쓴다. 첫 줄이 고른 첫 달보다 늦으면 그 앞은 아직 계산하지 않은 것이다.
      const first = models.months[0]?.month;
      if (!range.isDefault && (first === undefined || first > range.from))
        return {
          kind: 'gap',
          targetId,
          businessNumber: number,
          period: neededPeriod(input.current, range)
        };
      const card = presentCheckCard(read.score, models);
      if (card !== null)
        return {
          kind: 'scored',
          targetId,
          businessNumber: number,
          card,
          period: neededPeriod(input.current, range)
        };
      const placed = models.months.some((month) => month.auctionCount > 0);
      return {
        kind: 'empty',
        reason: placed ? 'no-value' : 'no-auctions',
        targetId,
        businessNumber: number
      };
    }
  }
}
