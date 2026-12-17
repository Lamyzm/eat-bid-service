/**
 * @module 책임: 공고·학교 상세 지난 공고 판의 참가제한지역 낙찰 점(`listAreaAwardPoints`) — 조건 기준 값을 거름으로 바꾸고, 점과 조건 칸마다
 * "바꾸면 남는 건수"를 한 build에서 읽는 use case를 소유한다(06 §6.1 ①, 08 §8.6).
 */
import { canonicalDecimal, krw, type BidRate, type Money } from "@eatbid/domain";
import { Effect } from "effect";

import type {
  AwardPointPeriod,
  AwardPointPeriodBounds,
  AwardPointRecord,
  AwardPointsReader,
  AwardPointsScope,
} from "./award-points-reader";
import { ProcurementDependencyUnavailable } from "./failures";
import type { MartBuildLineage } from "./mart-build-lineage";

/** 한 응답의 점 상한이다. 공개 계약 `maxAwardPoints`와 같다. */
export const AWARD_POINTS_LIMIT = 5_000;

/**
 * "기초금액 비슷한 공고"의 범위다 — 기준 기초금액의 0.5배~2배(양끝 포함). 시안(notice-pre)과 사장님 확인(12-14)이 쓴 범위이고, 예정가격을
 * 기초금액 축으로 옮겨도 되는 구간(`COMPARABLE_PLANNED_TO_BASE`)과 우연히 같은 숫자일 뿐 뜻은 다르다 — 그 상수를 바꿔도 이 범위는
 * 따라가지 않는다. 바꾸면 화면 칸 글(`기초금액 N만~M만 원`)이 응답의 범위를 그대로 그리므로 web은 고치지 않는다.
 */
const BASE_AMOUNT_NEAR = { minHalves: 1n, maxHalves: 4n } as const;

export interface ListAreaAwardPointsInput {
  readonly eligibilityAreaId: bigint;
  readonly period: AwardPointPeriod;
  readonly floorRate: BidRate | null;
  readonly baseAmountNear: Money | null;
  readonly off: ReadonlySet<"floor-rate" | "base-amount">;
}

/** 지역 id가 eaT 참가제한지역 코드값이 아니다. 404다. */
export class AwardPointsAreaNotFound extends Error {
  constructor(readonly eligibilityAreaId: bigint) {
    super(`Eligibility area ${eligibilityAreaId} was not found`);
    this.name = "AwardPointsAreaNotFound";
  }
}

/** 원 단위 소수 둘째까지의 금액에 반의 배수를 곱한다(×0.5·×2). 정수 전(錢)으로 셈해 반올림이 없다 — 0.5배의 끝 전은 올리지 않고 버린다. */
function halves(money: Money, count: bigint): Money {
  const [whole = "0", fraction = ""] = money.amount.split(".");
  const cents = BigInt(`${whole}${fraction.padEnd(2, "0")}`) * count / 2n;
  const text = cents.toString().padStart(3, "0");
  return krw(canonicalDecimal(`${text.slice(0, -2)}.${text.slice(-2)}`, 2));
}

export function baseAmountRange(near: Money): { readonly min: Money; readonly max: Money } {
  return { min: halves(near, BASE_AMOUNT_NEAR.minHalves), max: halves(near, BASE_AMOUNT_NEAR.maxHalves) };
}

/**
 * 응답 한 장이다. 활성 build가 없으면 `lineage`·`bounds`가 null이고 점과 건수가 0이다. 거름은 요청이 기준 값을 보낸 것만 있고, 켜짐과
 * 뒤집은 건수(`ifToggled`)를 함께 싣는다.
 */
export interface AreaAwardPointsRecord {
  readonly period: AwardPointPeriod;
  readonly lineage: MartBuildLineage | null;
  readonly bounds: Readonly<Record<AwardPointPeriod, AwardPointPeriodBounds>> | null;
  readonly points: readonly AwardPointRecord[];
  readonly periods: Readonly<Record<AwardPointPeriod, number>>;
  readonly floorRate: { readonly value: BidRate; readonly applied: boolean; readonly ifToggled: number } | null;
  readonly baseAmount: { readonly min: Money; readonly max: Money; readonly applied: boolean; readonly ifToggled: number } | null;
}

/** 조건 입력이다. 범위(지역·기관)만 빼고 지역 점과 기관 점이 같은 입력을 쓴다. */
export type AwardPointsConditionInput = Omit<ListAreaAwardPointsInput, "eligibilityAreaId">;

/**
 * 조건 기준 값을 거름으로 바꾸고 한 build에서 점과 칸 건수를 읽는다. 지역 점(#931)과 기관 점(#933)이 같은 규칙을 쓰도록 한 곳에 둔다.
 * 범위가 없으면(없는 지역·기관) null이다 — 실패 종류는 부른 쪽이 정한다.
 */
export async function readAwardPoints(
  reader: AwardPointsReader,
  scope: AwardPointsScope,
  input: AwardPointsConditionInput,
): Promise<AreaAwardPointsRecord | null> {
  const floorRate = input.floorRate === null ? null : { value: input.floorRate, applied: !input.off.has("floor-rate") };
  const baseAmount = input.baseAmountNear === null
    ? null
    : { value: baseAmountRange(input.baseAmountNear), applied: !input.off.has("base-amount") };
  const read = await reader.read({ scope, period: input.period, floorRate, baseAmount, limit: AWARD_POINTS_LIMIT });
  if (read.kind === "scope-not-found") return null;
  const counts = read.kind === "read" ? read.counts : { periods: { "12m": 0, "6m": 0 }, floorRateToggled: 0, baseAmountToggled: 0 };
  return {
    period: input.period,
    lineage: read.kind === "read" ? read.lineage : null,
    bounds: read.kind === "read" ? read.bounds : null,
    points: read.kind === "read" ? read.points : [],
    periods: counts.periods,
    floorRate: floorRate === null ? null : { ...floorRate, ifToggled: counts.floorRateToggled ?? 0 },
    baseAmount: baseAmount === null ? null : { ...baseAmount.value, applied: baseAmount.applied, ifToggled: counts.baseAmountToggled ?? 0 },
  };
}

export class ListAreaAwardPoints {
  constructor(private readonly reader: AwardPointsReader) {}

  execute(input: ListAreaAwardPointsInput): Effect.Effect<AreaAwardPointsRecord, AwardPointsAreaNotFound | ProcurementDependencyUnavailable> {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) => cause instanceof AwardPointsAreaNotFound ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(input: ListAreaAwardPointsInput): Promise<AreaAwardPointsRecord> {
    const record = await readAwardPoints(this.reader, { kind: "area", areaCodeValueId: input.eligibilityAreaId }, input);
    if (record === null) throw new AwardPointsAreaNotFound(input.eligibilityAreaId);
    return record;
  }
}
