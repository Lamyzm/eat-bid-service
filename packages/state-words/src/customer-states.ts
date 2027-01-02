/**
 * @module 책임: 고객이 보는 상태(state-words §3.1)의 코드별 글·할 일·그림 열쇠·움직임을 소유한다. 글을 바꾸면 정본 문서와 이 사전을 같은
 * 변경에서 고친다 — 시험이 정본 표의 코드 목록과 이 사전을 맞춰 본다.
 *
 * 문구는 "무슨 일인지 + 할 일" 두 줄까지다. 변명·안심 문장을 붙이지 않고, 할 일이 없으면 둘째 줄을 비운다(§1 결정 4).
 */
import { seconds, type ElapsedMilliseconds, type FloorRate, type Temporal } from "@eatbid/domain";
import type { ArtKey } from "./art.js";
import type { HelpAnchor, StateAction, StateDetail, StateExtraLine, StateMotion, StateText, StateTone, StateWeight } from "./entry.js";
import { businessNumberText, dayText, elapsedText, minutesBetween, objectParticle, percentText, timeText } from "./format.js";

/** 상태마다 글에 끼우는 사실. 날짜를 쓰는 상태는 오늘도 받는다 — 올해가 아니면 연도까지 쓰기 때문이다. */
export interface CustomerStateFacts {
  "page.not-found": undefined;
  "page.failed": { readonly referenceId?: string };
  "page.offline": undefined;
  "page.maintenance": { readonly endsAt?: Temporal.ZonedDateTime; readonly today: Temporal.PlainDate };
  "page.sign-in": undefined;
  /** `subject`는 무엇을 못 불러왔는지다(`명단`, `공고`). */
  "block.read-failed": { readonly subject: string };
  "block.forbidden": undefined;
  "block.empty.results": undefined;
  "block.empty.area-search": undefined;
  "block.empty.work": undefined;
  /** `scope`는 걸어 둔 지역과 품목이다(`경남 의령군 육류`). 다른 조건까지 걸려 한 이름으로 부르지 못하면 비운다. */
  "block.empty.work-filtered": { readonly scope?: string };
  /** 지역 상세에서 고른 기간에 그 참가제한지역 공고가 한 건도 없다. */
  "block.empty.area-period": undefined;
  "block.empty.today-notices": undefined;
  "block.empty.today-results": undefined;
  "block.no-business": undefined;
  loading: undefined;
  "value.pass-waiting": undefined;
  "value.pass-ended": { readonly expiresOn: Temporal.PlainDate; readonly today: Temporal.PlainDate };
  "value.pass-ending": { readonly expiresOn: Temporal.PlainDate; readonly today: Temporal.PlainDate };
  "value.not-yet": { readonly schoolName: string };
  /** 하한율은 공고의 낙찰하한율이다(`88` → `하한율 88%`). */
  "value.not-offered": { readonly schoolName: string; readonly floorRate: FloorRate };
  "value.area-unset": undefined;
  "business.checking": undefined;
  /** 넣을 지역을 모르는 사업장의 이름이다(상호, 없으면 같은 화면 값 칸과 같은 `N번 사업장`). 계정의 다른 사업장 목록은 그대로 보인다. */
  "business.checking-some": { readonly businesses: readonly string[] };
  "business.other-owner": undefined;
  "firm.unobserved": undefined;
  "school.first-auction": undefined;
  "eatbid.sign-in": undefined;
  "eatbid.setup": undefined;
  "eatbid.forbidden": undefined;
  "business.unregistered": { readonly businessNumber: string };
  "eat.sign-in": undefined;
  "eat.open-detail": undefined;
  "cell.read-failed": { readonly subject: string };
  "cell.save-failed": undefined;
  "cell.sign-out-failed": undefined;
  "cell.sign-out-unconfirmed": undefined;
  /** 지금 도는 수집이 시작한 시각이다. 오늘이면 시각만, 아니면 날짜까지 쓴다. */
  "intake.collecting": { readonly startedAt: Temporal.ZonedDateTime; readonly today: Temporal.PlainDate };
  /**
   * 늦음은 마지막 발행 회차가 끝난 뒤 흐른 분으로 말한다. 기준 시각은 브라우저 시계가 아니라 서버가 판정한 시각(`asOf`)이다 —
   * 판정 근거와 같은 "지금"이어야 한다(ADR 0121 결정 5). 한 번도 끝난 회차가 없으면 분을 쓰지 않는다.
   */
  "intake.late": { readonly lastPublishedAt: Temporal.Instant | null; readonly asOf: Temporal.Instant };
  "intake.unknown": undefined;
}

export type CustomerStateCode = keyof CustomerStateFacts;

/** 불러오는 중이 이만큼 길어지면 `block.read-failed`로 바꾼다(§5). 계속 도는 그림이 실패를 숨기지 않게 한다. */
export const LOADING_GIVES_UP_AFTER: ElapsedMilliseconds = seconds(10);

export interface CustomerStateEntry<Code extends CustomerStateCode = CustomerStateCode> {
  readonly code: Code;
  readonly audience: "customer";
  readonly weight: StateWeight;
  /** 표 칸·칩에 들어가는 짧은 말. 정본에 짧은 말이 있는 상태만 갖는다. */
  readonly label?: StateText<CustomerStateFacts[Code]>;
  /** 무슨 일인지 한 문장(해요체). */
  readonly title: StateText<CustomerStateFacts[Code]>;
  readonly detail?: StateDetail<CustomerStateFacts[Code]>;
  readonly actions: readonly StateAction[];
  readonly lines: readonly StateExtraLine[];
  /**
   * 표지 옆 `도움말` 링크가 갈 글이다. 값이 안 뜬 까닭을 고객이 스스로 풀 수 있는 표지(값·사업장·확장 연결)에만 둔다. 화면 고장, 단추 하나로
   * 풀리는 표지, 빈 목록에는 도움말 글이 풀어 줄 것이 없어 두지 않는다(onboarding plan §6.2, state-words §3.1 끝 목록).
   */
  readonly help?: HelpAnchor;
  readonly art: ArtKey;
  readonly motion: StateMotion;
  readonly tone: StateTone;
}

type Dictionary = { readonly [Code in CustomerStateCode]: CustomerStateEntry<Code> };

const RETRY: StateAction = Object.freeze({ kind: "retry", label: "다시 시도" });
const PASS_LINES: readonly StateExtraLine[] = Object.freeze(["contact", "bank"]);
const NONE: readonly never[] = Object.freeze([]);

function entry<Code extends CustomerStateCode>(code: Code, rest: Omit<CustomerStateEntry<Code>, "code" | "audience" | "actions" | "lines"> & Partial<Pick<CustomerStateEntry<Code>, "actions" | "lines">>): CustomerStateEntry<Code> {
  return Object.freeze({ code, audience: "customer", actions: NONE, lines: NONE, ...rest });
}

export const CUSTOMER_STATES: Dictionary = Object.freeze({
  "page.not-found": entry("page.not-found", { weight: "page", title: "찾는 화면이 없어요", actions: [{ kind: "back", label: "뒤로" }, { kind: "go-home", label: "결과로 가기" }], art: "not-found", motion: "once", tone: "neutral" }),
  "page.failed": entry("page.failed", { weight: "page", title: "문제가 생겼어요", detail: ({ referenceId }) => (referenceId ? [`참조 번호 ${referenceId}`] : []), actions: [RETRY], art: "failed", motion: "shake-twice", tone: "danger" }),
  // 다시 이어지면 상태가 저절로 사라지므로 할 일 줄이 없다.
  "page.offline": entry("page.offline", { weight: "page", title: "인터넷이 끊겼어요", art: "offline", motion: "once", tone: "caution" }),
  "page.maintenance": entry("page.maintenance", { weight: "page", title: "지금 점검 중이에요", detail: ({ endsAt, today }) => (endsAt ? [`끝나는 시각 ${timeText(endsAt, today)}`] : []), art: "maintenance", motion: "once", tone: "caution" }),
  "page.sign-in": entry("page.sign-in", { weight: "page", title: "로그인이 필요해요", actions: [{ kind: "sign-in", label: "Google로 로그인" }], art: "sign-in", motion: "none", tone: "brand" }),
  "block.read-failed": entry("block.read-failed", { weight: "block", title: ({ subject }) => `${subject}${objectParticle(subject)} 불러오지 못했어요`, actions: [RETRY], art: "read-failed", motion: "shake-twice", tone: "danger" }),
  "block.forbidden": entry("block.forbidden", { weight: "block", title: "이 계정으로는 볼 수 없어요", actions: [{ kind: "sign-in", label: "다른 계정으로 로그인" }], art: "forbidden", motion: "once", tone: "neutral" }),
  // 빈 목록은 화면마다 한 줄이다. 화면을 지을 때 그 화면의 코드를 `block.empty.<화면>`으로 더한다.
  "block.empty.results": entry("block.empty.results", { weight: "block", title: "이번 달 개찰된 공고가 아직 없어요", art: "empty-results", motion: "once", tone: "neutral" }),
  "block.empty.area-search": entry("block.empty.area-search", { weight: "block", title: "맞는 지역이 없어요", art: "empty-area-search", motion: "none", tone: "neutral" }),
  "block.empty.work": entry("block.empty.work", { weight: "block", title: "진행 중인 공고가 없어요", art: "empty-work", motion: "none", tone: "neutral" }),
  // 걸어 둔 조건 때문에 빈 목록이다. 할 일(조건 지우기)은 화면이 단추로 붙인다 — 조건 상태는 화면이 안다.
  "block.empty.work-filtered": entry("block.empty.work-filtered", { weight: "block", title: ({ scope }) => (scope === undefined ? "조건에 맞는 공고가 없어요" : `${scope} 공고 가운데 마감 전인 것이 없어요`), art: "empty-work-filtered", motion: "none", tone: "neutral" }),
  "block.empty.area-period": entry("block.empty.area-period", { weight: "block", title: "이 기간에 올라온 공고가 없어요", detail: () => ["같은 시도의 다른 지역을 골라 보세요."], art: "empty-area-period", motion: "none", tone: "neutral" }),
  "block.empty.today-notices": entry("block.empty.today-notices", { weight: "block", title: "오늘 들어온 새 공고가 아직 없어요", art: "empty-today-notices", motion: "none", tone: "neutral" }),
  "block.empty.today-results": entry("block.empty.today-results", { weight: "block", title: "오늘 받은 개찰 결과가 아직 없어요", art: "empty-today-results", motion: "none", tone: "neutral" }),
  "block.no-business": entry("block.no-business", { weight: "block", title: "등록한 사업장이 없어요", actions: [{ kind: "register", label: "사업장 등록" }], art: "no-business", motion: "once", tone: "brand" }),
  // 블록과 칸 둘 다에 쓰며 무게는 블록이다. 10초가 넘으면 `block.read-failed`로 바뀐다(LOADING_GIVES_UP_AFTER).
  loading: entry("loading", { weight: "block", title: "불러오는 중이에요", art: "loading", motion: "loop", tone: "neutral" }),
  "value.pass-waiting": entry("value.pass-waiting", { help: "value-pass-waiting", weight: "block", label: "이용권 없음", title: "이용권 없음", lines: PASS_LINES, art: "pass-waiting", motion: "once", tone: "brand" }),
  "value.pass-ended": entry("value.pass-ended", { help: "value-pass-ended", weight: "block", label: "이용권 만료", title: "이용권 만료", detail: ({ expiresOn, today }) => [`만료일 ${dayText(expiresOn, today)}`], lines: PASS_LINES, art: "pass-ended", motion: "once", tone: "caution" }),
  // 값이 있을 때 값과 넣기 단추 아래에 붙는 칩이다. 넣기 단추와 다투지 않게 움직이지 않는다.
  "value.pass-ending": entry("value.pass-ending", { help: "value-pass-ending", weight: "cell", label: ({ expiresOn, today }) => `${dayText(expiresOn, today)} 만료`, title: ({ expiresOn, today }) => `${dayText(expiresOn, today)} 만료`, actions: [{ kind: "contact", label: "연장 문의" }], lines: PASS_LINES, art: "pass-ending", motion: "none", tone: "caution" }),
  // 다시 볼 시각은 원천이 없어 적지 않고, 아침마다 전화를 부르지 않게 문의 줄도 두지 않는다(§3.1).
  "value.not-yet": entry("value.not-yet", { help: "value-not-yet", weight: "block", label: "계산 전", title: "아직 계산 전이에요", detail: ({ schoolName }) => [schoolName], art: "not-yet", motion: "once", tone: "neutral" }),
  "value.not-offered": entry("value.not-offered", { help: "value-not-offered", weight: "block", title: "이 공고는 값을 드리지 않아요", detail: ({ schoolName, floorRate }) => [schoolName, `하한율 ${percentText(floorRate)}%`], art: "not-offered", motion: "once", tone: "neutral" }),
  // 지금 서버는 내지 않는 상태다. 값을 줄 지역은 계정의 자리가 정해 지역 미정인 사업장이 없다(ADR 0156). 배포가 겹치는 동안 앞 버전 서버의 응답을 그리려고
  // 남겼고, 화면의 갈래와 함께 지운다(#1645). 그래서 도움말 글을 잇지 않는다. 표지(`label`)는 사업장 이름 옆, 까닭(`title`)은 `–` 칸의 팁으로 읽힌다.
  "value.area-unset": entry("value.area-unset", { weight: "cell", label: "지역 미정", title: "넣을 지역이 정해지면 값이 나와요", art: "value-area-unset", motion: "none", tone: "neutral" }),
  "business.checking": entry("business.checking", { help: "business-checking", weight: "block", title: "이 사업장은 확인 중이에요", detail: () => ["담당자가 연락드릴게요"], art: "business-checking", motion: "once", tone: "neutral" }),
  // 일부 사업장만 지역을 모를 때 목록 위 한 줄이다. 그 사업장 몫이 목록에 빠졌다는 사실과 할 일을 말한다(#482).
  "business.checking-some": entry("business.checking-some", { help: "business-checking-some", weight: "cell", title: ({ businesses }) => `사업장 ${businesses.length}곳은 확인 중이에요`, detail: ({ businesses }) => [businesses.join(" · "), "담당자가 연락드릴게요"], art: "business-checking-some", motion: "none", tone: "neutral" }),
  "business.other-owner": entry("business.other-owner", { help: "business-other-owner", weight: "block", title: "이 사업장 값은 다른 계정에서 받고 있어요", lines: ["contact"], art: "other-owner", motion: "once", tone: "neutral" }),
  "firm.unobserved": entry("firm.unobserved", { help: "firm-unobserved", weight: "block", title: "이 사업자번호의 투찰 기록을 아직 못 찾았어요", actions: [{ kind: "register", label: "번호 다시 넣기" }], lines: ["contact"], art: "firm-unobserved", motion: "once", tone: "neutral" }),
  // 학교 기록이 없어도 상세 분석을 접지 않는다 — 비워 두는 대신 첫 공고라는 사실을 말하고, 아래 칸·지역 층이 판을 잇는다(#499).
  "school.first-auction": entry("school.first-auction", { weight: "cell", label: "첫 공고", title: "이 학교 첫 공고예요", art: "school-first-auction", motion: "none", tone: "neutral" }),
  "eatbid.sign-in": entry("eatbid.sign-in", { help: "eatbid-sign-in", weight: "block", title: "eatbid 로그인이 필요해요", actions: [{ kind: "sign-in", label: "eatbid 로그인" }], art: "eatbid-sign-in", motion: "none", tone: "brand" }),
  "eatbid.setup": entry("eatbid.setup", { help: "eatbid-setup", weight: "block", title: "사이트에서 처음 설정을 해 주세요", actions: [{ kind: "open-site", label: "사이트에서 처음 설정" }], art: "eatbid-setup", motion: "none", tone: "brand" }),
  // HTTP 403(세션·소유 문제)이다. 이용권 상태와 합치면 이용권 있는 고객에게 이용권 글이 뜬다(§3.1).
  "eatbid.forbidden": entry("eatbid.forbidden", { help: "eatbid-forbidden", weight: "block", title: "이 계정으로는 값을 볼 수 없어요", actions: [{ kind: "open-site", label: "사이트에서 로그아웃" }], art: "eatbid-forbidden", motion: "once", tone: "neutral" }),
  "business.unregistered": entry("business.unregistered", { help: "business-unregistered", weight: "block", title: "등록 안 된 사업장이에요", detail: ({ businessNumber }) => [`사업자번호 ${businessNumberText(businessNumber)}`], actions: [{ kind: "open-site", label: "사이트에서 사업장 등록" }], art: "business-unregistered", motion: "once", tone: "neutral" }),
  "eat.sign-in": entry("eat.sign-in", { help: "eat-sign-in", weight: "block", title: "eaT에 로그인해 주세요", art: "eat-sign-in", motion: "none", tone: "neutral" }),
  "eat.open-detail": entry("eat.open-detail", { help: "eat-open-detail", weight: "block", title: "eaT 공고 상세를 열어 주세요", art: "eat-open-detail", motion: "none", tone: "neutral" }),
  "cell.read-failed": entry("cell.read-failed", { weight: "cell", title: ({ subject }) => `${subject}${objectParticle(subject)} 불러오지 못했어요`, actions: [RETRY], art: "cell-read-failed", motion: "none", tone: "danger" }),
  "cell.save-failed": entry("cell.save-failed", { weight: "cell", title: "저장하지 못했어요", actions: [RETRY], art: "cell-save-failed", motion: "none", tone: "danger" }),
  "cell.sign-out-failed": entry("cell.sign-out-failed", { weight: "cell", title: "로그아웃하지 못했어요", art: "cell-sign-out-failed", motion: "none", tone: "danger" }),
  "cell.sign-out-unconfirmed": entry("cell.sign-out-unconfirmed", { weight: "cell", title: "로그아웃을 확인하지 못했어요", detail: () => ["새로고침해 주세요"], art: "cell-sign-out-unconfirmed", motion: "none", tone: "caution" }),
  // 수집 표지(ADR 0121, PDR-0032). 판정은 서버가 하고 사전은 글만 고른다. `수집 중`은 오늘 수집 머리만 띄운다(02 §2.5).
  "intake.collecting": entry("intake.collecting", { weight: "cell", label: "수집 중", title: ({ startedAt, today }) => `수집 중 · ${timeText(startedAt, today)} 시작`, art: "intake-collecting", motion: "none", tone: "neutral" }),
  // 늦음은 위험 빨강 한 단이다. 화면이 고칠 수 없으니 eaT에서 직접 보는 길만 둔다. #907 결과가 나오면 이 한 줄만 고친다(02 §2.7).
  "intake.late": entry("intake.late", { weight: "cell", label: "수집 늦음", title: ({ lastPublishedAt, asOf }) => (lastPublishedAt === null ? "수집 기록 없음" : `마지막 수집 ${elapsedText(minutesBetween(lastPublishedAt, asOf))} 전`), actions: [{ kind: "open-site", label: "eaT에서 확인" }], art: "intake-late", motion: "none", tone: "danger" }),
  // 표지를 못 읽어도 목록은 그대로 두고 시각 자리만 비운다(02 §2.5).
  "intake.unknown": entry("intake.unknown", { weight: "cell", title: "마지막 수집 –", art: "intake-unknown", motion: "none", tone: "neutral" }),
});

/** 그리는 쪽이 받는 글. 사실을 끼운 뒤라 문자열만 남는다. */
export interface CustomerStateCopy {
  readonly code: CustomerStateCode;
  readonly label?: string;
  readonly title: string;
  readonly detail: readonly string[];
}

const resolve = <Facts>(text: StateText<Facts>, facts: Facts): string => (typeof text === "function" ? text(facts) : text);

/** 상태 코드와 사실로 그릴 글을 만든다. 사실이 없는 상태는 둘째 인자를 받지 않는다. */
export function customerStateCopy<Code extends CustomerStateCode>(code: Code, ...facts: CustomerStateFacts[Code] extends undefined ? [] : [CustomerStateFacts[Code]]): CustomerStateCopy {
  const state = CUSTOMER_STATES[code] as CustomerStateEntry<Code>;
  const given = facts[0] as CustomerStateFacts[Code];
  const label = state.label === undefined ? undefined : resolve(state.label, given);
  return Object.freeze({ code, ...(label === undefined ? {} : { label }), title: resolve(state.title, given), detail: state.detail ? state.detail(given) : [] });
}
