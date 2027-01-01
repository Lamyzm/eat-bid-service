/**
 * @module 책임: 값 build 하나가 계산 대상으로 받은 업체마다 값을 만들었는지, 학습 기억이 모자라 건너뛰었는지(`mart.learned_pick_value_firm`)를 소유한다.
 *
 * 값 줄(`mart.learned_pick_value`)만으로는 "계산했는데 넣을 공고가 없었다"와 "기억이 모자라 건너뛰었다"와 "대상이 아니었다"가 모두 줄
 * 없음으로 같아진다. 운영 화면 사업장 줄의 `학습 값 · 계산 시각`/`계산식 값 · 투찰 기록 적음`이 이 표를 읽는다(ADR 0089 결정 6). 집합을
 * 배열 열 둘이 아니라 줄로 두는 이유는 한 업체가 한 build에서 결과 하나만 갖는다는 것을 PK가 지키게 하려는 것이다.
 *
 * 그 build의 대상 업체 집합은 이 표의 줄 전부이고, 값 build의 멱등 판단(이미 같은 대상으로 활성인가)도 이것을 읽는다.
 */
import { sql } from "drizzle-orm";
import { bigint, check, primaryKey, varchar } from "drizzle-orm/pg-core";

import { martSchema } from "../namespaces.js";
import { martBuild } from "./build.js";

export const learnedPickValueFirmOutcomes = ["computed", "below-memory-minimum"] as const;

export const learnedPickValueFirm = martSchema.table(
  "learned_pick_value_firm",
  {
    buildId: bigint("build_id", { mode: "bigint" })
      .notNull()
      .references(() => martBuild.buildId),
    // 업체 번호에 FK를 걸지 않는다(`learned_pick_value`와 같은 이유 — 수집이 쓰는 core 표의 잠금).
    supplierPartyId: bigint("supplier_party_id", { mode: "bigint" }).notNull(),
    // `computed`는 값을 만든 업체다(자리의 지역에 열린 마감 전 하한 90% 공고가 없으면 값 줄이 0개일 수 있다). `below-memory-minimum`은 기억 공고가
    // 문턱(`learnedPickMemoryMinimumRounds`)보다 적어 새 값을 만들지 못한 업체이고, 서버는 값 줄이 없는 공고에 계산식 값을 낸다.
    // 기억이 넉넉하던 앞 build에서 옮겨 적은 값 줄은 있을 수 있다(ADR 0148 결정 2).
    outcome: varchar("outcome", { length: 24, enum: learnedPickValueFirmOutcomes }).notNull(),
  },
  (table) => [
    primaryKey({ name: "learned_pick_value_firm_pkey", columns: [table.buildId, table.supplierPartyId] }),
    check(
      "learned_pick_value_firm_outcome_known",
      sql`${table.outcome} in ('computed', 'below-memory-minimum')`,
    ),
  ],
);
