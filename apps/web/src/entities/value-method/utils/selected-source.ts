/**
 * @module 책임: 서버가 준 `selectedSource`에서, 보는 범위의 `eatbid 추천`이 어느 방식과 같은 값인지와 달마다 다르면 어느 달이 어느 방식인지를 정한다. 낙찰
 * 건수나 값이 같다는 것으로는 정하지 않는다 — 우연히 같을 수 있다(#1406).
 */
import {
  VALUE_METHODS,
  type MyValueMethodWinsV1Response,
  type SelectableValueMethod,
  type ValueMethod
} from '@eatbid/contracts/api/v1/me';

export interface SelectedSource {
  /** 범위 전체에서 `eatbid 추천`과 같은 방식이다. 섞였거나 모르면 null이고, 그때는 합치지 않는다. */
  readonly sole: SelectableValueMethod | null;
  /** 견준 공고가 있는 달만, 이른 달부터다. 그 달에 같은 방식이 없으면(사업장마다 다르거나 값을 나눴으면) null이다. */
  readonly months: readonly {
    readonly month: string;
    readonly method: SelectableValueMethod | null;
  }[];
}

/** 단추와 표가 방식을 부르는 이름이다. */
export const SOURCE_NAME: Readonly<Record<SelectableValueMethod, string>> = {
  k2: 'K2',
  b0: 'B0',
  v6: 'V6'
};

/** @param response 값 방식 집계다. `include=selected-source`를 묻지 않았으면 모르는 것이라 합치지 않는다. */
export function selectedSourceOf({
  methods,
  selectedSource
}: Pick<MyValueMethodWinsV1Response, 'methods' | 'selectedSource'>): SelectedSource {
  const counted = new Set(
    methods
      .find(({ method }) => method === 'selected')
      ?.months.flatMap(({ month, figures }) => (figures.compared === 0 ? [] : [month]))
  );
  return {
    sole: selectedSource?.method ?? null,
    months: selectedSource?.months.filter(({ month }) => counted.has(month)) ?? []
  };
}

/** `eatbid 추천`과 합친 방식은 따로 세우지 않는다. */
export function shownMethods(sole: SelectableValueMethod | null): readonly ValueMethod[] {
  return VALUE_METHODS.filter((method) => method !== sole);
}

/** 합친 방식을 고른 것은 `eatbid 추천`을 고른 것이다. */
export function mergedMethod(method: ValueMethod, sole: SelectableValueMethod | null): ValueMethod {
  return method === sole ? 'selected' : method;
}

/** 그 달의 `eatbid 추천`과 같은 방식이다. @param month `2026-12` 꼴이다. */
export function monthSource(
  { sole, months }: SelectedSource,
  month: string
): SelectableValueMethod | null {
  return sole ?? months.find((entry) => entry.month === month)?.method ?? null;
}

/** 이보다 여러 번 바뀌면 한 줄에 서지 않는다. */
const MOST_RUNS = 3;

/** 섞인 범위를 `1~9월 V6, 10~12월 K2`로 적는다. 섞이지 않았거나, 달 이름이 겹치거나, 한 줄에 서지 않으면 null이다. 같은 방식이 없는 달은 적지 않는다. */
export function sourceRuns({ sole, months }: SelectedSource): string | null {
  const repeated = new Set(months.map(({ month }) => month.slice(5))).size < months.length;
  if (sole !== null || repeated) return null;
  const runs: { method: SelectableValueMethod | null; from: number; through: number }[] = [];
  for (const { month, method } of months) {
    const at = Number(month.slice(5));
    const last = runs.at(-1);
    if (last?.method === method) last.through = at;
    else runs.push({ method, from: at, through: at });
  }
  const named = runs.flatMap(({ method, from, through }) =>
    method === null
      ? []
      : [`${from === through ? `${from}월` : `${from}~${through}월`} ${SOURCE_NAME[method]}`]
  );
  return named.length === 0 || named.length > MOST_RUNS ? null : named.join(', ');
}
