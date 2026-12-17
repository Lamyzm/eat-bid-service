/**
 * @module 책임: 상태 그림 열쇠와 그림 묶음 G(단별 묶음·라이선스·출처 표시)의 대응을 소유한다. 그림 파일은 싣지 않는다 — 번들이 다른
 * web과 확장이 열쇠를 각자 파일에 잇는다(state-words §2·§4).
 */
import type { StateWeight } from "./entry.js";

/**
 * 상태마다 하나인 그림 열쇠. 같은 그림을 두 상태에 돌려 쓰지 않는다(§1 결정 5) — 시험이 사전 전체에서 열쇠가 겹치지 않는지 본다.
 */
export type ArtKey =
  | "not-found"
  | "failed"
  | "offline"
  | "maintenance"
  | "sign-in"
  | "read-failed"
  | "forbidden"
  | "empty-results"
  | "empty-area-search"
  | "empty-area-period"
  | "empty-work"
  | "empty-work-filtered"
  | "empty-today-notices"
  | "empty-today-results"
  | "no-business"
  | "loading"
  | "pass-waiting"
  | "pass-ended"
  | "pass-ending"
  | "not-yet"
  | "not-offered"
  | "business-checking"
  | "value-area-unset"
  | "business-checking-some"
  | "other-owner"
  | "firm-unobserved"
  | "school-first-auction"
  | "eatbid-sign-in"
  | "eatbid-setup"
  | "eatbid-forbidden"
  | "business-unregistered"
  | "eat-sign-in"
  | "eat-open-detail"
  | "cell-read-failed"
  | "cell-save-failed"
  | "cell-sign-out-failed"
  | "cell-sign-out-unconfirmed"
  | "intake-collecting"
  | "intake-late"
  | "intake-unknown"
  | "welcome";

/**
 * 상태가 아니라 문 화면(첫 화면)이 쓰는 그림 열쇠다. 상태 사전에 항목이 없어도 그림을 골라 두므로, 사전의 상태가 쓰는 열쇠와 함께
 * 이 목록만 원천을 가질 수 있다 — 시험이 둘 밖의 원천을 막는다(web redesign 01 §1.2).
 */
export const SCREEN_ART_KEYS: readonly ArtKey[] = Object.freeze(["welcome"]);

export type ArtFamilyId = "fluent-animated" | "fluent-3d" | "tossface" | "tabler";

export interface ArtFamily {
  readonly id: ArtFamilyId;
  readonly name: string;
  /** 패키지 `licenses/` 안의 전문 파일. Tabler는 npm 패키지가 전문을 싣는다. */
  readonly licenseFile: string | null;
  readonly license: "MIT" | "Tossface";
  /** 화면에 보여야 하는 출처 표시. MIT 묶음은 화면 표시 의무가 없고 번들에 고지문을 싣는다. */
  readonly attribution: string | null;
  /** 그림이 스스로 움직이는가. 아니면 CSS 움직임만 쓰고, 토스페이스는 그마저 쓰지 않는다(§4). */
  readonly animation: "built-in" | "css" | "never";
}

export const ART_FAMILIES: Readonly<Record<ArtFamilyId, ArtFamily>> = Object.freeze({
  "fluent-animated": Object.freeze({ id: "fluent-animated", name: "Fluent Emoji Animated", licenseFile: "licenses/fluentui-emoji-MIT.txt", license: "MIT", attribution: null, animation: "built-in" }),
  "fluent-3d": Object.freeze({ id: "fluent-3d", name: "Fluent Emoji 3D", licenseFile: "licenses/fluentui-emoji-MIT.txt", license: "MIT", attribution: null, animation: "css" }),
  tossface: Object.freeze({ id: "tossface", name: "토스페이스", licenseFile: "licenses/tossface-LICENSE.txt", license: "Tossface", attribution: "토스팀에서 제공한 토스페이스", animation: "never" }),
  tabler: Object.freeze({ id: "tabler", name: "Tabler Icons", licenseFile: null, license: "MIT", attribution: null, animation: "css" }),
} satisfies Record<ArtFamilyId, ArtFamily>);

/**
 * 묶음 G: 전체 화면은 Fluent 움직임(상태 진입 때 불러오고 첫 장면은 Fluent 3D), 블록은 Fluent 3D 정지, 칸·줄은 Tabler다. 토스페이스는
 * 단이 아니라 글 안의 한 글자 그림이라 이 표에 없고 web만 쓴다 — 조각 하나가 1MB 안팎이라 확장에 넣지 않는다(§4 추천 G, 2026-12-09 결정).
 */
export const ART_FAMILY_BY_WEIGHT: Readonly<Record<StateWeight, ArtFamilyId>> = Object.freeze({
  page: "fluent-animated",
  block: "fluent-3d",
  cell: "tabler",
});

/** 전체 화면 그림의 첫 장면. 움직이는 그림을 불러오기 전에 보인다(§5). */
export const PAGE_STILL_FAMILY: ArtFamilyId = "fluent-3d";

export interface ArtSource {
  /** Fluent·토스페이스 글리프를 고르는 이모지 코드 포인트 열(ZWJ·이체 선택자 포함). 세 묶음이 같은 유니코드 이름을 쓴다. */
  readonly emoji: string;
  /** 칸·줄 단의 Tabler 아이콘 이름. */
  readonly tabler: string;
}

/**
 * 그림을 고른 열쇠만 원천을 갖는다. 2026-12-09 시안 ⑫(그림 비교판)에서 고른 여섯과 web redesign(#909)에서 더한 셋이다. 나머지는 그림을 고르기 전이라 비워 두고,
 * 그리는 쪽은 원천이 없으면 그림 없이 글만 그린다. 고를 때 이 표에 더한다(#382 web, #383 확장).
 */
export const ART_SOURCES: Readonly<Partial<Record<ArtKey, ArtSource>>> = Object.freeze({
  "not-found": Object.freeze({ emoji: "\u{1F9D0}", tabler: "zoom-question" }),
  failed: Object.freeze({ emoji: "\u{1F635}\u{200D}\u{1F4AB}", tabler: "mood-sad-dizzy" }),
  offline: Object.freeze({ emoji: "\u{1F329}\u{FE0F}", tabler: "wifi-off" }),
  "pass-waiting": Object.freeze({ emoji: "\u{1F91D}", tabler: "ticket-off" }),
  loading: Object.freeze({ emoji: "\u{23F3}", tabler: "loader-2" }),
  "not-yet": Object.freeze({ emoji: "\u{23F0}", tabler: "alarm" }),
  // 점검·로그인 필요는 web redesign 상태 판 ⑤(2026-12-13, #909)에서 골랐다. 로그인 필요는 로그인 화면과 같은 열쇠라 같은 그림이다.
  maintenance: Object.freeze({ emoji: "\u{1F6E0}\u{FE0F}", tabler: "tool" }),
  "sign-in": Object.freeze({ emoji: "\u{1F44B}", tabler: "hand-stop" }),
  welcome: Object.freeze({ emoji: "\u{1F389}", tabler: "confetti" }),
});
