/** @module 책임: 고객 응답이 다른 업체 이름을 실을 때 그 이름을 보였는지·가렸는지의 상태 어휘와 그 상태를 요청하는 include 꼴을 소유한다. */
import { z } from "zod";

/**
 * 다른 업체 이름 하나의 공개 상태다(ADR 0099 결정 6·7, #681).
 *
 * - `shown`: 이름과 업체 ID를 그대로 실었다. 이름 칸이 null이면 원천에 이름이 없었던 것이다(`업체 이름 없음`).
 * - `withheld`: 정정 요청으로 이름을 내린 업체다. 이름과 업체 ID를 비웠다 — ID가 남으면 업체 상세로 다시 찾는다.
 * - `no-pass`: 요청 계정에 이용권이 없어 자기 업체가 아닌 이름과 ID를 비웠다(ADR 0089 결정 1의 어휘).
 *
 * 비우기는 이 상태를 요청하지 않아도 늘 한다. 상태 칸은 `include`에 `name-state`를 보낸 요청에만 싣는다 — 늘 실으면 배포 중
 * 옛 web이 모르는 key로 strict 응답을 통째로 거부한다. 다만 업체 ID를 null로 비운 줄은 옛 web의 응답 검사를 통과하지 못해, 배포
 * 사이에 가린 업체가 섞인 응답은 옛 web에서 그 칸 오류로 보인다. 이름은 어느 쪽이든 나가지 않는다.
 */
export const firmNameStateSchema = z.enum(["shown", "withheld", "no-pass"]).meta({ id: "FirmNameState" });

export type FirmNameState = z.infer<typeof firmNameStateSchema>;

/** 이름 상태를 요청하는 include 값이다. */
export const firmNameStateInclude = "name-state" as const;

/**
 * 여러 값을 받는 include query다. query string의 값 하나는 문자열로, 여럿은 배열로 오므로 파싱 직전에 한 번만 배열로 편다
 * (`bid-board`의 include와 같은 꼴). 원래 한 값만 받던 include에 `name-state`를 더해도 옛 web이 보내던 한 값은 그대로 통한다.
 */
export function includeListSchema<const Value extends string>(values: readonly [Value, ...Value[]]) {
  return z.preprocess(
    (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
    z.array(z.enum(values)).min(1).max(values.length),
  );
}
