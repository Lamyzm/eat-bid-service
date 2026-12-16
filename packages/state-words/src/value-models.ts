/**
 * @module 책임: 값 모델 목록 칸(ADR 0124)의 화면 글 — 모델마다 이름·한 줄 설명, 이번 달 선정 이유 세 문장, 성적 한 줄 — 을 소유한다.
 *
 * 모델 id는 서버가 불투명 문자열로 보낸다(ADR 0114 결정 1). 이 사전에 없는 id는 id를 대문자로 보이고 설명을 비운다 — 새 모델이 서버에 먼저
 * 들어와도 화면이 깨지지 않게 하려는 것이다. 이름·설명의 사실 원천은 값 모델 장부(`docs/architecture/value-model-registry.md`)다.
 * 어느 모델을 쓰라는 조언 문구는 두지 않는다(AGENTS 8) — 이유 문장은 규칙이 무엇을 했는지만 말한다.
 */

export interface ValueModelWords {
  readonly name: string;
  readonly description: string;
}

const MODELS: Readonly<Record<string, ValueModelWords>> = {
  k2: { name: "K2", description: "전국 공고로 배운 신경망이 공고마다 고른 값" },
  v6: { name: "V6", description: "이 사업장 지난 공고를 바탕으로, 공고마다 기초금액과 참여 업체 수에 맞춰 고른 값" },
  b0: { name: "B0", description: "이 사업장 지난 석 달 공고를 바탕으로 정해, 이번 달 모든 공고에 똑같이 쓰는 값" },
};

export function valueModelWords(modelId: string): ValueModelWords {
  return MODELS[modelId] ?? { name: modelId.toUpperCase(), description: "" };
}

/** 이번 달 선정 이유다(사장님 확정 2026-12-17). 서버 이유 코드 셋과 일대일이다. */
export const VALUE_MODEL_SELECTION_REASONS = {
  leader: "최근 6개월 성적 1등",
  kept: "1·2등 차이가 작아 지난달 선정 유지",
  "few-records": "기록이 적어 전국 1등",
} as const satisfies Record<"leader" | "kept" | "few-records", string>;

export type ValueModelSelectionReasonCode = keyof typeof VALUE_MODEL_SELECTION_REASONS;

/** 이번 달 선정을 말하는 머리 글이다. */
export const VALUE_MODEL_SELECTED_LABEL = "이번 달 선정";

/**
 * 성적 한 줄이다(사장님 확정 2026-12-17, #1049). 다른 업체 투찰과 예정가격은 그대로 두고 그 업체 값만 바꾼 재생 건수다. 한 달이라도 성적이
 * 없으면 숫자를 지어내지 않고 `성적 없음`이다.
 */
export function valueModelWinsText(wins: number | null): string {
  return wins === null ? "이 기간엔 계산할 기록이 없어요" : `이 값을 넣었다면 낙찰 ${wins}건`;
}

/**
 * 펼친 모델 목록 머리 한 줄이다. 성적 숫자가 몇 건 가운데인지(표본)와, 다른 업체 투찰과 예정가격은 그대로 두고 이 사업장 값만 바꿔 센
 * 재생이라는 뜻을 같은 자리에서 한 번 밝힌다(ui-words `이 값을 넣었다면 낙찰 N건` 줄).
 */
export function valueModelsBasisText(auctions: number): string {
  return `아래 낙찰 건수는 넣은 공고 ${auctions}건에서 이 사업장 값만 모델 값으로 바꿔 다시 계산했어요(다른 업체 값과 예정가격은 그대로)`;
}

/** 목록을 여는 줄의 글이다. 기간은 `2026-06~11`처럼 같은 해면 끝 달만 줄인다. */
export function valueModelsSummaryText(count: number, windowFrom: string, windowTo: string): string {
  const [fromYear, fromMonth] = windowFrom.split("-");
  const [toYear, toMonth] = windowTo.split("-");
  const period = fromYear === toYear ? `${fromYear}-${fromMonth}~${toMonth}` : `${windowFrom}~${windowTo}`;
  return `모델 ${count}개 · 최근 6개월(${period})`;
}
