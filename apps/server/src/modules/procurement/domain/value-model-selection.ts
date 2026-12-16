/**
 * @module 책임: 업체 하나의 달별 재생 성적에서 달마다 `이번 달 선정` 모델 하나를 정하는 규칙(최근 6개월 재생 낙찰 1등, 운 구간 안의
 * 차이면 지난달 선정 유지, 기록이 적으면 전국 1등)과 그 규칙의 판을 소유한다(ADR 0124).
 *
 * 선정은 저장하지 않고 활성 성적 build에서 매번 같은 답으로 파생한다. 입력이 같은 성적과 같은 규칙 판이면 답이 같아서, 기록할 사용자
 * 상태가 아니다(AGENTS 1). 사슬은 성적이 있는 가장 이른 결정 달에서 전국 1등으로 시작한다 — 지난달 선정이 이번 달 답에 들어가므로
 * 시작점이 정해져 있어야 같은 성적에서 같은 답이 나온다.
 *
 * 문턱의 근거는 실험실 확인 달 전국 3,855업체 실측이다(ADR 0124 Context). 문턱 없이 1등을 고르면 다음 달 낙찰이 모두 K2보다 1~2%
 * 적었고, 1.5·√(1등 낙찰) 문턱이면 손해가 없었다. 숫자를 바꾸려면 새 판과 같은 실측이 함께 있어야 한다.
 */

/** 선정 후보 모델이다. 순서는 동점일 때 고르는 차례이기도 하다(지난달 선정이 먼저, 그다음 이 순서). */
export const SELECTABLE_VALUE_MODELS = ["k2", "v6", "b0"] as const;
export type SelectableValueModel = (typeof SELECTABLE_VALUE_MODELS)[number];

export const VALUE_MODEL_SELECTION = {
  version: "sel-2026-12-16",
  /** 성적 창의 달 수다(사장님 결정 2026-12-15). */
  windowMonths: 6,
  /** 1등이 지난달 선정보다 `switchMargin × √(1등 재생 낙찰)`건 넘게 앞서야 바꾼다. */
  switchMargin: 1.5,
  /** 기록이 적은 업체가 받는 전국 성적 1등이다(장부 결정 3, 실험실 전국 확인 달 K2 1.0656 > V6 1.0344 > B0 1). */
  nationalFirst: "k2",
} as const satisfies {
  readonly version: string;
  readonly windowMonths: number;
  readonly switchMargin: number;
  readonly nationalFirst: SelectableValueModel;
};

/** 한 달 × 한 모델의 재생 낙찰이다. 그 달 모델이 값을 내지 못했으면(기억 70건 미만, K2 보관 모형 없음) `null`이다. */
export interface MonthModelWins {
  /** 개찰 달(KST) `YYYY-MM`이다. */
  readonly month: string;
  readonly modelId: SelectableValueModel;
  readonly replayWins: number | null;
  /** 그 달 업체가 실제로 넣은 하한 90% 공고 수다. 모델과 상관없이 같다. */
  readonly auctionCount: number;
}

/**
 * - `leader`: 창 1등이 지난달 선정과 같거나, 운 구간보다 크게 앞서 바꿨다.
 * - `kept`: 1등이 따로 있지만 차이가 운 구간 안이라 지난달 선정을 유지했다.
 * - `few-records`: 창 6달 가운데 세 모델 성적이 다 있지 않은 달이 있어 전국 1등을 받았다.
 */
export type ValueModelSelectionReason = "leader" | "kept" | "few-records";

export interface ValueModelSelection {
  /** 선정이 쓰이는 달 `YYYY-MM`이다. */
  readonly month: string;
  readonly modelId: SelectableValueModel;
  readonly reason: ValueModelSelectionReason;
  /** 창의 첫 달·끝 달 `YYYY-MM`이다. */
  readonly windowFrom: string;
  readonly windowTo: string;
  /** 창 6달 모델별 재생 낙찰 합이다. 한 달이라도 값이 없던 모델은 `null`이다. */
  readonly windowWins: Readonly<Record<SelectableValueModel, number | null>>;
  /** 창 6달에 업체가 넣은 공고 수다. */
  readonly windowAuctionCount: number;
  readonly ruleVersion: string;
}

function monthIndex(month: string): number {
  const [year = "0", mon = "1"] = month.split("-");
  return Number(year) * 12 + Number(mon) - 1;
}

function monthName(index: number): string {
  return `${String(Math.floor(index / 12)).padStart(4, "0")}-${String((index % 12) + 1).padStart(2, "0")}`;
}

function decide(
  table: ReadonlyMap<number, ReadonlyMap<SelectableValueModel, MonthModelWins>>,
  decision: number,
  incumbent: SelectableValueModel,
): ValueModelSelection {
  const { windowMonths, switchMargin, nationalFirst, version } = VALUE_MODEL_SELECTION;
  const window = Array.from({ length: windowMonths }, (_, offset) => decision - windowMonths + offset);
  const windowWins = Object.fromEntries(SELECTABLE_VALUE_MODELS.map((model) => {
    let total = 0;
    for (const month of window) {
      const wins = table.get(month)?.get(model)?.replayWins;
      if (wins === undefined || wins === null) return [model, null];
      total += wins;
    }
    return [model, total];
  })) as Record<SelectableValueModel, number | null>;
  const windowAuctionCount = window.reduce((sum, month) => {
    const any = [...(table.get(month)?.values() ?? [])][0];
    return sum + (any?.auctionCount ?? 0);
  }, 0);
  const base = {
    month: monthName(decision),
    windowFrom: monthName(window[0]!),
    windowTo: monthName(window.at(-1)!),
    windowWins,
    windowAuctionCount,
    ruleVersion: version,
  };
  if (SELECTABLE_VALUE_MODELS.some((model) => windowWins[model] === null)) {
    return { ...base, modelId: nationalFirst, reason: "few-records" };
  }
  const wins = (model: SelectableValueModel) => windowWins[model] ?? 0;
  // 동점이면 지난달 선정, 그다음 후보 차례다. 운 구간 안의 차이로 모델이 오가지 않게 하려는 것과 같은 까닭이다.
  const order = [incumbent, ...SELECTABLE_VALUE_MODELS.filter((model) => model !== incumbent)];
  const leader = order.reduce((best, model) => (wins(model) > wins(best) ? model : best), incumbent);
  if (leader === incumbent) return { ...base, modelId: incumbent, reason: "leader" };
  const gap = wins(leader) - wins(incumbent);
  return gap > switchMargin * Math.sqrt(wins(leader))
    ? { ...base, modelId: leader, reason: "leader" }
    : { ...base, modelId: incumbent, reason: "kept" };
}

/**
 * `month`의 선정이다. 성적이 있는 가장 이른 달부터 창이 들어가는 달마다 차례로 정하고, 각 달의 답을 다음 달의 "지난달 선정"으로 쓴다.
 * 창을 채울 성적이 없으면(성적 자체가 없거나 짧으면) 그 달은 `few-records`로 전국 1등이다.
 */
export function selectValueModel(rows: readonly MonthModelWins[], month: string): ValueModelSelection {
  const table = new Map<number, Map<SelectableValueModel, MonthModelWins>>();
  for (const row of rows) {
    const index = monthIndex(row.month);
    const byModel = table.get(index) ?? new Map<SelectableValueModel, MonthModelWins>();
    byModel.set(row.modelId, row);
    table.set(index, byModel);
  }
  const target = monthIndex(month);
  const first = table.size === 0 ? target : Math.min(...table.keys());
  const start = Math.min(first + VALUE_MODEL_SELECTION.windowMonths, target);
  let incumbent: SelectableValueModel = VALUE_MODEL_SELECTION.nationalFirst;
  let selection = decide(table, start, incumbent);
  for (let decision = start + 1; decision <= target; decision += 1) {
    incumbent = selection.modelId;
    selection = decide(table, decision, incumbent);
  }
  return selection;
}
