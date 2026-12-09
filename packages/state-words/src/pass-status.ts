/**
 * @module 책임: 이용권 상태 네 가지의 화면 이름을 소유한다. 내 계정과 운영 화면이 같은 이름으로 부른다(ui-words "한 대상 한 이름").
 *
 * 가입 승인은 따로 없다 — 이용권 발급이 곧 승인이다(ADR 0089). 그래서 `승인 대기`·`곧 끝남` 같은 이름을 두지 않는다.
 */
export type PassStatus = "waiting" | "active" | "ending" | "ended";

export const PASS_STATUS_LABELS: Readonly<Record<PassStatus, string>> = Object.freeze({
  waiting: "이용권 없음",
  active: "이용 중",
  ending: "만료 7일 전",
  ended: "이용권 만료",
});

/** 운영 화면만 쓰는 고객 표지. 이용권 이력이 없고 `새 고객에서 빼기`를 누르지 않은 고객이다. */
export const NEW_CUSTOMER_LABEL = "새 고객";
