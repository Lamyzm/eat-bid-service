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

/**
 * 이름에 조사를 붙인 주격 글이다. 영문과 숫자로 끝나는 이름은 읽는 소리(`V6` 브이육, `K2` 케이투)로 조사가 정해져 받침 규칙으로 고를 수 없으므로
 * 이름마다 적는다. 여기 없는 모델은 이름 없이 쓴다.
 */
const MODEL_SUBJECTS: Readonly<Record<string, string>> = { k2: "K2가", v6: "V6이", b0: "B0이" };

const MODELS: Readonly<Record<string, ValueModelWords>> = {
  k2: { name: "K2", description: "전국 공고로 배운 신경망이 공고마다 고른 값" },
  v6: { name: "V6", description: "이 사업장 지난 공고를 바탕으로, 공고마다 기초금액과 참여 업체 수에 맞춰 고른 값" },
  b0: { name: "B0", description: "이 사업장 지난 석 달 공고를 바탕으로 정해, 이번 달 모든 공고에 똑같이 쓰는 값" },
};

export function valueModelWords(modelId: string): ValueModelWords {
  return MODELS[modelId] ?? { name: modelId.toUpperCase(), description: "" };
}

/** 이번 달 선정 이유 가운데 숫자가 끼지 않는 둘이다(사장님 결정 2026-12-17 "추천대로"). `kept`는 숫자가 끼므로 `valueModelSelectionReasonText`가 짓는다. */
export const VALUE_MODEL_SELECTION_REASONS = {
  leader: "최근 6개월 성적 1등",
  "few-records": "이 사업장 기록이 적어 전국 1등 방식을 써요",
} as const satisfies Record<"leader" | "few-records", string>;

/**
 * 선정 규칙 판마다 "바꾸는 기준"의 배수다. 1등이 지난달 선정보다 `배수 × √(1등 재생 낙찰)`건 넘게 앞서야 바꾼다. 원천은 서버
 * `apps/server/src/modules/procurement/domain/value-model-selection.ts`의 `VALUE_MODEL_SELECTION`(ADR 0124)이고, 같은지는 이 패키지 시험이
 * 그 파일을 읽어 지킨다. 모르는 판이면 숫자를 지어내지 않고 숫자 없는 문장을 낸다.
 */
const SWITCH_MARGINS: Readonly<Record<string, number>> = { "sel-2026-12-16": 1.5 };

export interface ValueModelSelectionReasonInput {
  readonly selection: {
    readonly modelId: string;
    readonly reason: "leader" | "kept" | "few-records";
    readonly ruleVersion: string;
  };
  /** 모델마다 창 6개월 재생 낙찰이다(값 모델 목록 칸의 줄). 1등은 이 가운데 가장 큰 값이다. */
  readonly models: readonly { readonly modelId: string; readonly windowWins: number | null }[];
}

/**
 * 이번 달 선정 이유 한 줄이다. 유지 문장은 무엇을 쓰는지(지난달과 같음)를 먼저 말하고, 1등을 두고도 바꾸지 않은 까닭을 뒤에 둔다. `kept`는 1등과
 * 지난달 선정(= 이번 달 선정)의 재생 낙찰 차이(N)와 바꾸는 기준(M)을 업체마다 넣는다.
 *
 * M은 "이만큼 차이가 나면 바꾼다"의 가장 작은 건수다: 규칙이 `차이 > 배수 × √1등`이고 차이는 정수라 `내림(배수 × √1등) + 1`이다. 소수
 * (6.0건)나 반올림(1등 18건이면 6.36 → 6)을 보이면 "6건 차이인데 왜 유지냐"처럼 문장과 규칙이 어긋나므로, 늘 N < M이 되는 이 정수를 쓴다.
 */
export function valueModelSelectionReasonText(input: ValueModelSelectionReasonInput): string {
  const { selection, models } = input;
  if (selection.reason !== "kept") return VALUE_MODEL_SELECTION_REASONS[selection.reason];
  const margin = SWITCH_MARGINS[selection.ruleVersion];
  const wins = models.map((line) => line.windowWins);
  const selectedWins = models.find((line) => line.modelId === selection.modelId)?.windowWins ?? null;
  if (margin === undefined || selectedWins === null || wins.length === 0 || wins.some((value) => value === null)) {
    return "지난달과 같아요. 1등과 차이가 작아 바꾸지 않았어요";
  }
  const leader = models.reduce((best, line) => ((line.windowWins ?? 0) > (best.windowWins ?? 0) ? line : best));
  const leaderWins = leader.windowWins ?? 0;
  const threshold = Math.floor(margin * Math.sqrt(leaderWins)) + 1;
  const subject = MODEL_SUBJECTS[leader.modelId];
  return `지난달과 같아요. ${subject === undefined ? "1등이" : `1등 ${subject}`} 낙찰 ${leaderWins - selectedWins}건 앞서지만, ${threshold}건 이상 앞서야 바꿔요`;
}

export type ValueModelSelectionReasonCode = ValueModelSelectionReasonInput["selection"]["reason"];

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

/** 확장 패널의 모델 칸을 펼친 면의 첫 줄이다. 낙찰 건수가 바로 위 접힌 칸에 있어 `아래`라고 쓰지 않는다. */
export function valueModelsPanelBasisText(auctions: number): string {
  return `낙찰 건수는 넣은 공고 ${auctions}건에서 이 사업장 값만 모델 값으로 바꿔 다시 계산했어요`;
}

/** 목록을 여는 줄의 글이다. 기간은 `2026-06~11`처럼 같은 해면 끝 달만 줄인다. */
export function valueModelsSummaryText(count: number, windowFrom: string, windowTo: string): string {
  const [fromYear, fromMonth] = windowFrom.split("-");
  const [toYear, toMonth] = windowTo.split("-");
  const period = fromYear === toYear ? `${fromYear}-${fromMonth}~${toMonth}` : `${windowFrom}~${windowTo}`;
  return `모델 ${count}개 · 최근 6개월(${period})`;
}
