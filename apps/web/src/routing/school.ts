/**
 * @module 책임: 학교 화면으로 가는 주소(숫자 기관 ID와 고른 사업장)를 만든다. 결과·공고 상세·확장 학교 줄이 같은 주소를 쓴다.
 *
 * 주소의 식별자는 기관의 내부 숫자 ID다. 학교 이름은 관측 라벨이라 정체성이 아니므로 주소에 넣지 않는다(AGENTS 2). 고른 사업장을
 * 읽는 쪽(학교 화면의 nuqs parser)과 이름이 어긋나지 않는지는 그 segment의 시험이 이 함수의 결과를 되읽어 확인한다.
 */
export type SchoolRoute = `/organizations/${string}` | `/organizations/${string}?${string}`;

export interface SchoolRouteInput {
  readonly organizationId: string;
  /** 고른 사업장 id다. 없으면 첫 사업장이라 주소에서 뺀다 — 같은 화면이 두 주소를 갖지 않게 한다. */
  readonly firm?: string | null;
}

export function buildSchoolRoute(input: SchoolRouteInput): SchoolRoute {
  const path = `/organizations/${encodeURIComponent(input.organizationId)}` as const;
  if (input.firm === undefined || input.firm === null) return path;
  return `${path}?${new URLSearchParams({ firm: input.firm }).toString()}`;
}
