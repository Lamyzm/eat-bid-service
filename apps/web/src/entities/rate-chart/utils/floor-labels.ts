/**
 * @module 책임: 하한미달 점마다 `하한보다 N%p 아래` 라벨을 점 밑 한 줄에 놓을지, 점별 라벨을 빼고 범례 한 줄로 접을지 정한다.
 *
 * 라벨이 점에서 멀리 밀리면 어느 점의 값인지 헷갈린다(#281 영업 판정 r2, 24달 신성유통). 그래서 밀림 상한과 점 수 문턱을 넘으면
 * 라벨을 억지로 펴지 않고 범례로 접는다. 점별 값은 툴팁과 값 표가 계속 말한다.
 */

/** 한 보기에 점별 라벨을 다는 하한미달 점의 최대 수다. 넘으면 범례로 접는다. */
export const LABEL_POINT_LIMIT = 3;
/** 라벨 가운데가 자기 점에서 가로로 밀릴 수 있는 최대 거리(그림 단위 px)다. */
export const LABEL_MAX_SHIFT = 32;
/** 이웃 라벨 사이 최소 틈이다. */
export const LABEL_GAP = 12;

export type LabelRequest = {
  readonly key: string;
  /** 점의 가로 위치다. */
  readonly x: number;
  readonly text: string;
};

export type PlacedLabel = LabelRequest & {
  /** 라벨 가운데다. */
  readonly center: number;
  readonly width: number;
};

export type LabelPlan =
  | { readonly kind: 'points'; readonly labels: readonly PlacedLabel[] }
  | { readonly kind: 'legend' };

/**
 * 14px 굵은 Pretendard 글자 폭의 어림이다. 브라우저 밖에서 자리를 정해야 하므로 글자 종류별 폭으로 잰다. 한글은 정사각에 가깝고
 * 숫자·기호는 좁다. 조금 넓게 잡아 실제 글자가 이웃과 붙지 않게 한다.
 */
export function labelWidth(text: string): number {
  let width = 0;
  for (const char of text) {
    if (/[가-힣]/u.test(char)) width += 14.5;
    else if (char === ' ') width += 4;
    else if (char === '.') width += 4.5;
    else if (char === '%') width += 12.5;
    else width += 8.8;
  }
  return Math.ceil(width);
}

/**
 * 점 순서를 지킨 채 겹치지 않게 펴고, 그림 양끝 안으로 밀어 넣는다. 순서를 지키므로 리더선끼리 엇갈리지 않는다. 한 라벨이라도
 * 상한보다 밀리거나 양끝 안에 다 들어가지 않으면 범례로 접는다.
 */
export function planFloorLabels(
  requests: readonly LabelRequest[],
  bounds: { readonly left: number; readonly right: number }
): LabelPlan {
  if (requests.length === 0) return { kind: 'points', labels: [] };
  if (requests.length > LABEL_POINT_LIMIT) return { kind: 'legend' };

  const sorted = requests
    .toSorted((first, second) => first.x - second.x)
    .map((request) => ({ ...request, width: labelWidth(request.text) }));
  const centers = sorted.map((label) =>
    Math.min(Math.max(label.x, bounds.left + label.width / 2), bounds.right - label.width / 2)
  );
  for (let index = 1; index < sorted.length; index += 1) {
    const minimum =
      centers[index - 1]! + (sorted[index - 1]!.width + sorted[index]!.width) / 2 + LABEL_GAP;
    centers[index] = Math.max(centers[index]!, minimum);
  }
  for (let index = sorted.length - 1; index >= 0; index -= 1) {
    const limit =
      index === sorted.length - 1
        ? bounds.right - sorted[index]!.width / 2
        : centers[index + 1]! - (sorted[index]!.width + sorted[index + 1]!.width) / 2 - LABEL_GAP;
    centers[index] = Math.min(centers[index]!, limit);
  }

  const labels = sorted.map((label, index) => ({ ...label, center: centers[index]! }));
  const fits = labels.every(
    (label) =>
      label.center - label.width / 2 >= bounds.left &&
      Math.abs(label.center - label.x) <= LABEL_MAX_SHIFT
  );
  return fits ? { kind: 'points', labels } : { kind: 'legend' };
}
