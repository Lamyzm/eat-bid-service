/**
 * @module 책임: 상태 사전 한 항목의 꼴(단·움직임·색·할 일·덧붙는 줄)을 소유한다. 글의 내용은 `customer-states`·`operator-reasons`가,
 * 그림 자원의 대응은 `art`가 소유한다.
 *
 * 이 패키지는 React·DOM을 모른다. web과 확장이 같은 사전을 import하고 그리는 방법은 각자 정한다(state-words §1 결정 1). 서버는 상태
 * 코드만 보내고 글은 응답에 싣지 않으므로, 옛 확장은 자기 사전의 글을 그린다(결정 2).
 */

/** 그림의 무게. 같은 상태도 단이 바뀌면 그림 묶음이 바뀐다(state-words §1 결정 5, §4 G). */
export type StateWeight = "page" | "block" | "cell";

/**
 * 움직임. 전체 화면은 들어올 때 한 번 재생하고 마지막 장면에서 멈추며, 오류는 흔들림 두 번까지다. `prefers-reduced-motion`이면 첫
 * 장면만 보인다 — 그 판단은 그리는 쪽이 한다(§5).
 */
export type StateMotion = "none" | "once" | "loop" | "shake-twice";

/** #240 색 토큰으로만 칠한다. 초록은 없다(§2). */
export type StateTone = "neutral" | "brand" | "caution" | "danger";

/** 단추가 하는 일. 이동할 주소는 화면이 정한다 — 사전은 라우트를 모른다. */
export type StateActionKind = "retry" | "sign-in" | "open-site" | "register" | "go-home" | "back" | "contact";

export interface StateAction {
  readonly kind: StateActionKind;
  /** 단추 글. 명사형이다(ui-words 짧게 쓰기 7). */
  readonly label: string;
}

/**
 * 운영 설정에서 오는 줄. 연락처는 운영자 전화번호, 입금 계좌는 은행·계좌번호·예금주다. 값이 비어 있으면 줄을 그리지 않는다 — 그래서
 * 글이 아니라 자리만 사전에 둔다(§3.1, #410).
 */
export type StateExtraLine = "contact" | "bank";

/**
 * 공개 도움말 `/help`의 글 하나를 가리키는 anchor 이름이다(ADR 0096 결정 3). web 표지와 확장 패널이 같은 이름으로 링크하고, `/help` 화면이 같은
 * 이름으로 글 id를 단다 — 그래서 이름을 한 곳(이 사전)이 소유한다. 이름은 표지 코드의 점을 하이픈으로 바꾼 것이다. 주소는 화면이 붙인다.
 */
export type HelpAnchor =
  | "value-pass-waiting"
  | "value-pass-ended"
  | "value-pass-ending"
  | "value-not-yet"
  | "value-not-offered"
  | "business-checking"
  | "business-checking-some"
  | "business-other-owner"
  | "business-unregistered"
  | "firm-unobserved"
  | "eatbid-sign-in"
  | "eatbid-setup"
  | "eatbid-forbidden"
  | "eat-sign-in"
  | "eat-open-detail";

/**
 * 표지가 아닌 `/help` 글의 anchor 이름이다. `내 계정` 준비 순서와 확장 첫 설치 탭이 이 글로 바로 간다(onboarding spec §1.2·§1.3). 확장
 * `onInstalled`가 여는 주소와 `/help`의 글 id가 어긋나면 첫 설치 탭이 글 머리가 아닌 화면 맨 위에 떨어지므로, 표지 anchor처럼 이 사전이
 * 이름을 소유하고 양쪽이 가져다 쓴다.
 */
export const HELP_GUIDE_ANCHORS = Object.freeze({
  /** `시작하기` 묶음 머리. 준비 순서 블록 끝의 `도움말` 링크가 간다. */
  start: "start",
  /** `확장 추가하기` 글. 준비 순서의 `추가하는 법`이 간다. */
  install: "install",
  /** `확장 열기` 글. 확장을 처음 설치했을 때 여는 새 탭이 간다. */
  openPanel: "open-panel",
} as const);

export type HelpGuideAnchor = (typeof HELP_GUIDE_ANCHORS)[keyof typeof HELP_GUIDE_ANCHORS];

/** 사실이 없는 상태는 `undefined`, 사실이 있으면 그 사실로 글을 만든다. */
export type StateText<Facts> = string | ((facts: Facts) => string);

/** 둘째 줄. 한 줄에 한 사실이라 줄 배열로 낸다(ui-words 원칙 6). 사실이 없으면 빈 배열이다. */
export type StateDetail<Facts> = (facts: Facts) => readonly string[];
