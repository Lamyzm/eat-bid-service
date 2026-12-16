/**
 * @module 책임: 학습 맞춤 값 읽기 port를 활성 값 build·모형 표·최신 개정본 비교 한 문장으로 구현하고 행을 application record로 닫는다.
 */
import { canonicalDecimal } from "@eatbid/domain";

import { instantOf } from "../../../account/infrastructure/drizzle/account-sql";
import type { LearnedPickFirmsReader, LearnedPickLookup, LearnedPickModelRecord, LearnedPickValues } from "../../application/learned-pick-reader";
import { kstMonth } from "../../domain/kst-month";
import type { AuctionReadDatabase } from "./drizzle-auction-reader";
import {
  activeLearnedPickValueBuildQuery,
  learnedPickValuesQuery,
  type LearnedPickValueBuildRow,
  type LearnedPickValueRow,
} from "./learned-pick-queries";
import { bigintValue } from "./postgres-row-values";

/** 후보 배수 격자의 양끝이다(0.0001 단위). 표의 check와 같다 — 밖의 값은 계약 위반이라 읽기를 실패시킨다. */
const MULTIPLE_MIN = 9800;
const MULTIPLE_MAX = 10040;
const SHA256 = /^[0-9a-f]{64}$/;

function rows<Row>(result: unknown): readonly Row[] {
  return Array.isArray(result) ? result as Row[] : [];
}

function required<T>(value: T | null, column: string): T {
  // 값 줄이 있는데 모형 근거가 비면 계보가 깨진 것이다. 근거 없는 값을 내지 않으려고 읽기 전체를 실패시킨다(물러서기로 닫힌다).
  if (value === null) throw new TypeError(`학습 맞춤 값 줄의 ${column}이 비었다`);
  return value;
}

function trainedBy(value: string): LearnedPickModelRecord["trainedBy"] {
  if (value === "operational" || value === "research-freeze") return value;
  throw new TypeError(`학습 맞춤 모형의 만든 방법 ${value}를 모른다`);
}

function modelOf(row: LearnedPickValueRow): LearnedPickModelRecord {
  const sha256 = required(row.model_sha256, "model_sha256").trim();
  if (!SHA256.test(sha256)) throw new TypeError("학습 맞춤 모형 sha256이 소문자 16진수 64자가 아니다");
  return {
    modelBuildId: bigintValue(required(row.model_build_id, "model_build_id")),
    sha256,
    trainedBy: trainedBy(required(row.trained_by, "trained_by")),
    codeVersion: required(row.calc_version, "calc_version"),
    openedMonth: kstMonth(required(row.award_month, "award_month_kst")),
    trainingFromMonth: kstMonth(required(row.train_from_month, "train_from_month_kst")),
    trainingThroughMonth: kstMonth(required(row.train_to_month, "train_to_month_kst")),
    validationMonth: kstMonth(required(row.validation_month, "validation_month_kst")),
    validationRatioToB0: canonicalDecimal(required(row.validation_b0_ratio, "validation_b0_ratio"), 6),
  };
}

function lookupOf(row: LearnedPickValueRow, models: Map<bigint, LearnedPickModelRecord>): LearnedPickLookup {
  if (row.inputs_same === null) return { kind: "no-value", modelAvailable: row.model_available };
  if (!row.inputs_same) return { kind: "auction-inputs-changed" };
  const multiple = Number(required(row.multiple_ten_thousandths, "multiple_ten_thousandths"));
  if (!Number.isInteger(multiple) || multiple < MULTIPLE_MIN || multiple > MULTIPLE_MAX) {
    throw new RangeError(`학습 맞춤 배수 ${multiple}가 후보 격자 밖이다`);
  }
  const parsed = modelOf(row);
  // 같은 모형을 쓴 줄은 같은 record를 가리킨다. 머리가 모형을 build 번호로 모은다.
  const model = models.get(parsed.modelBuildId) ?? parsed;
  models.set(model.modelBuildId, model);
  return {
    kind: "value",
    multipleTenThousandths: multiple,
    memoryRounds: Number(required(row.memory_round_count, "memory_round_count")),
    model,
  };
}

export class DrizzleLearnedPickReader implements LearnedPickFirmsReader {
  constructor(private readonly database: AuctionReadDatabase) {}

  async read(input: { readonly supplierPartyId: bigint; readonly auctionAttemptIds: readonly bigint[] }): Promise<LearnedPickValues> {
    const result = rows<LearnedPickValueRow>(input.auctionAttemptIds.length === 0
      ? []
      : await this.database.execute(learnedPickValuesQuery({ supplierPartyIds: [input.supplierPartyId], auctionAttemptIds: input.auctionAttemptIds })));
    // 업체 하나를 물을 때는 계약 위반을 그대로 던진다. 호출자가 물러서기로 닫는다.
    return result.length === 0 ? await this.emptyValues() : valuesOf(result);
  }

  async readFirms(input: {
    readonly supplierPartyIds: readonly bigint[];
    readonly auctionAttemptIds: readonly bigint[];
  }): Promise<ReadonlyMap<bigint, LearnedPickValues | null>> {
    if (input.supplierPartyIds.length === 0) return new Map();
    const result = rows<LearnedPickValueRow>(input.auctionAttemptIds.length === 0
      ? []
      : await this.database.execute(learnedPickValuesQuery(input)));
    // 최신 개정본을 하나도 찾지 못하면 모든 업체가 빈 값이고 머리의 build만 같다. 하나라도 찾으면 업체마다 같은 공고 줄이 있다.
    const empty = result.length === 0 ? await this.emptyValues() : null;
    const byFirm = new Map<bigint, LearnedPickValueRow[]>();
    for (const row of result) {
      const firm = bigintValue(row.supplier_party_id);
      const list = byFirm.get(firm) ?? [];
      list.push(row);
      byFirm.set(firm, list);
    }
    return new Map(input.supplierPartyIds.map((firm) => {
      if (empty !== null) return [firm, empty] as const;
      try {
        return [firm, valuesOf(byFirm.get(firm) ?? [])] as const;
      } catch {
        return [firm, null] as const;
      }
    }));
  }

  /** 물은 공고가 없거나 최신 개정본을 하나도 찾지 못했어도 머리에는 값 build 계산 시각을 싣는다. */
  private async emptyValues(): Promise<LearnedPickValues> {
    const [build] = rows<LearnedPickValueBuildRow>(await this.database.execute(activeLearnedPickValueBuildQuery()));
    return {
      valueBuild: build === undefined ? null : { buildId: bigintValue(build.build_id), computedAt: instantOf(build.computed_at) },
      byAuction: new Map(),
    };
  }
}

function valuesOf(result: readonly LearnedPickValueRow[]): LearnedPickValues {
  const first = result[0];
  const valueBuild = first === undefined || first.value_build_id === null || first.value_computed_at === null
    ? null
    : { buildId: bigintValue(first.value_build_id), computedAt: instantOf(first.value_computed_at) };
  const models = new Map<bigint, LearnedPickModelRecord>();
  const byAuction = new Map(result.map((row) => [bigintValue(row.auction_attempt_id), lookupOf(row, models)] as const));
  return { valueBuild, byAuction };
}
