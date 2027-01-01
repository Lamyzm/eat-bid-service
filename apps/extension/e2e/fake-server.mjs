/**
 * @module 책임: 확장 e2e가 쓰는 가짜 eatbid Server를 127.0.0.1에서만 연다. 사이트 로그인 쿠키를 심고, 세션·등록 사업장·공고 값·공고 기록
 * operation에 계약 schema로 확인한 고정 응답을 주며, eaT 관측 남기기는 진짜 Server처럼 Origin·본문을 확인하고, 받은 요청을 시험이 셀 수
 * 있게 적어 둔다. 확장 버전 판정(#488)은 시험이 `/__minimum`으로 최소 버전을, 이용권 기간(#383)은 `/__pass`로 이용권 칸을, `/__firms`로 사업장 수가 다른
 * 계정을 바꾼다. 계정마다의 자료는 `fake-accounts.mjs`가 갖는다.
 *
 * 경로는 `@eatbid/contracts` operation에서 읽는다(AGENTS 19). 응답 본문도 같은 schema로 parse해 두어 가짜가 진짜 계약과 어긋나면
 * 서버가 뜨지 않는다.
 */
import { createServer } from "node:http";

import {
  businessBidValueV1ResponseSchema,
  compareExtensionVersions,
  extensionV1Operations,
  meV1Operations,
  myBusinessBidValueV1Operations,
  myBusinessEatObservationV1Operations,
  myBusinessesV1ResponseSchema,
  myPanelNoticeV1Operations,
  myPanelNoticeV1ResponseSchema,
  myPanelTodayV1Operations,
  myReadinessV1Operations,
  recordBusinessEatObservationV1ResponseSchema,
  sessionV1Operations,
} from "@eatbid/contracts";

import { EXTENSION_ORIGIN } from "../scripts/extension-identity.mjs";
import { accountOf, recentYear, todayList } from "./fake-accounts.mjs";
import { OPEN_CLOSES_AT, PANEL_NOTICES } from "./fake-notices.mjs";
import { FAKE_SITE_OPEN_PAGE } from "./fake-site-page.mjs";
import { E2E_FAKE_SERVER_PORT } from "./ports.mjs";

const COOKIE = "fake-eatbid-session";
const compatibilityOperation = extensionV1Operations.getExtensionCompatibility;
const sessionOperation = sessionV1Operations.getCurrentSession;
const businessesOperation = meV1Operations.listMyBusinesses;
const bidValueOperation = myBusinessBidValueV1Operations.getMyBusinessBidValue;
const BID_VALUE_PATH = new RegExp(`^${bidValueOperation.openApiPath.replace("{businessId}", "([1-9][0-9]*)")}$`, "u");
const panelNoticeOperation = myPanelNoticeV1Operations.getMyPanelNotice;
const PANEL_NOTICE_PATH = new RegExp(`^${panelNoticeOperation.openApiPath.replace("{businessId}", "([1-9][0-9]*)")}$`, "u");
const observationOperation = myBusinessEatObservationV1Operations.recordMyBusinessEatObservation;
const OBSERVATION_PATH = new RegExp(`^${observationOperation.openApiPath.replace("{businessId}", "([1-9][0-9]*)")}$`, "u");
const RECORDED = recordBusinessEatObservationV1ResponseSchema.parse({ state: "recorded" });
const panelTodayOperation = myPanelTodayV1Operations.listMyPanelTodayNotices;
const readinessOperation = myReadinessV1Operations.getMyReadiness;
// 기본은 만료가 먼 쓰는 이용권이다. 값 아래 만료 칩이 없는 평소 패널이다.
const ACTIVE_PASS = { state: "active", expiresOn: "2027-06-30", endingSoon: false };
let pass = ACTIVE_PASS;

const ACTIVE_SESSION = sessionOperation.successResponses[200].schema.parse({
  state: "active",
  account: { displayName: "시험 계정", maskedEmail: "t***@example.com" },
  principalId: "1",
  workspace: { workspaceId: "1", name: "시험 워크스페이스", role: "owner" },
});
const SIGNED_OUT_SESSION = sessionOperation.successResponses[200].schema.parse({ state: "unauthenticated" });

// 합성 번호다. 9000000016만 체크섬을 통과하지만 확장은 체크섬을 보지 않고 eaT가 보인 열 자리를 그대로 맞춘다.
const BUSINESSES = myBusinessesV1ResponseSchema.parse({
  businesses: [
    { businessId: "41", businessNumber: "9000000016", registeredAt: "2026-12-01T00:00:00Z", supplier: { kind: "linked", supplierPartyId: "4101" }, location: null, supplierLabel: "해들푸드" },
    { businessId: "42", businessNumber: "9000000035", registeredAt: "2026-12-01T00:00:00Z", supplier: { kind: "linked", supplierPartyId: "4102" }, location: null, supplierLabel: "여우비축산" },
  ],
});

const auction = (displayBidNo) => ({
  auctionId: "2797346",
  displayBidNo,
  organizationLabel: "가온중학교",
  floorRate: { value: "90.000", unit: "percentage-points" },
  closesAt: OPEN_CLOSES_AT,
  title: "2027년 1월 육류 구매",
});
// 확장은 넣을 공고와 같은 값 칸(`valued`)을 받는다(#533). 서버가 고른 방법은 패널이 보지 않으므로 학습 값 하나로 둔다.
const learned = (amount, rate) => ({
  state: "value",
  method: "learned",
  position: { amount: { amount, currency: "KRW" }, baseRelativeRate: { value: rate, unit: "percentage-points" } },
});

/**
 * (등록 id, 공고번호)마다의 답이다. 목록에 없는 공고번호는 열린 공고에 없는 번호다. 금액은 Server처럼 `올림(기초금액 × % / 100)`이고
 * 기초금액은 가짜 eaT의 기본 기초가격 3,960,000원이다 — 확장이 두 기초금액이 같은지 이 식으로 본다.
 */
const BID_VALUES = new Map(
  Object.entries({
    "41 E261204-702470-0": { state: "valued", auction: auction("E261204-702470-0"), value: learned("3503135.00", "88.4630") },
    "42 E261204-702470-0": { state: "valued", auction: auction("E261204-702470-0"), value: learned("3489830.00", "88.1270") },
    "41 E261204-702475-0": { state: "valued", auction: auction("E261204-702475-0"), value: learned("3503135.00", "88.4630") },
    "41 E261204-702471-0": { state: "valued", auction: auction("E261204-702471-0"), value: { state: "not-computed" } },
    // 소수 넷째 자리 %다. eaT는 88.463로 보인다.
    "41 E261204-702472-0": { state: "valued", auction: auction("E261204-702472-0"), value: learned("3503155.00", "88.4635") },
    "42 E261204-702471-0": { state: "valued", auction: auction("E261204-702471-0"), value: { state: "not-computed" } },
    // 하한율·참여 업체 수가 계산 범위 밖이라 값을 내지 않는 공고다(#383).
    "41 E261204-702473-0": { state: "valued", auction: { ...auction("E261204-702473-0"), floorRate: { value: "88.000", unit: "percentage-points" } }, value: { state: "not-offered" } },
    "41 E261204-702474-0": { state: "valued", auction: { ...auction("E261204-702474-0"), floorRate: { value: "88.000", unit: "percentage-points" } }, value: { state: "not-offered" } },
  }).map(([key, body]) => [key, businessBidValueV1ResponseSchema.parse(body)]),
);
const NOT_FOUND = businessBidValueV1ResponseSchema.parse({ state: "auction-not-found" });

/** 사업장이 둘인 기본 계정이다. 해들푸드만 투찰 기록이 이어져 있다. */
const DEFAULT_ACCOUNT = {
  businesses: BUSINESSES,
  today: todayList([[1, "가온중학교", "육류", 90, ["41"]], [2, "달맞이초등학교", "육류", 88, []], [3, "모아들초등학교", "가공식품", 90, []]]),
  value: (businessId, bidNo) => BID_VALUES.get(`${businessId} ${bidNo}`) ?? null,
  notice(businessId, bidNo) {
    const found = PANEL_NOTICES.get(bidNo);
    if (found === undefined) return null;
    const year = [[1, 1, 2, 4, 3, 3, 1, 1, 4, 3, 3, 2], [1, 1, 2, 3, 3, 2, 1, 1, 4, 4, 3, 3]];
    return myPanelNoticeV1ResponseSchema.parse({ ...found, pass: "active", itemLabel: "육류", enteredBusinessIds: ["42"], recentYear: recentYear(year, businessId === "41") });
  },
};
let account = DEFAULT_ACCOUNT;

/** 값이나 기록에서 이용권이 있어야 보이는 것을 뺀다. */
const withoutPass = (record) => ({ ...record, pass: "none", ...("eatbid" in record ? { eatbid: { state: "none", reason: "not-offered" } } : {}) });

/** 진짜 Server처럼 물은 칸만 싣는다. 이용권이 없으면 `without-pass`로 물었을 때만 공고의 사실을 낸다. */
function noticeAnswer(record, include) {
  if (record === null) return { state: "auction-not-found" };
  const asked = new Set(include);
  if (pass.state !== "active" && !asked.has("without-pass")) return { state: "no-pass" };
  const { pass: _pass, itemLabel, enteredBusinessIds, recentYear: year, pastAwards, ...rest } = pass.state === "active" ? record : withoutPass(record);
  const mine = asked.has("my-businesses");
  return myPanelNoticeV1ResponseSchema.parse({
    ...rest,
    pastAwards: { ...pastAwards, rows: pastAwards.rows.map(({ wonBusinessId = null, ...row }) => (mine ? { ...row, wonBusinessId } : row)) },
    ...(asked.has("without-pass") ? { pass: _pass } : {}),
    ...(asked.has("item-label") ? { itemLabel } : {}),
    ...(mine ? { enteredBusinessIds } : {}),
    ...(asked.has("recent-year") ? { recentYear: year } : {}),
  });
}

/** 받은 요청이다. 시험이 "값 요청이 나가지 않았다"를 이 목록으로 본다. 관측은 본문과 Origin을 함께 적는다. */
const received = [];
/**
 * 버전 판정은 패널이 모을 때마다 맨 먼저 나간다. `received`에 섞으면 요청 목록을 그대로 맞추는 다른 시험이 모두 흔들리므로 따로 세고,
 * 최소 버전이 켜졌을 때 다른 요청이 하나도 나가지 않았음을 `received`로 본다. null이면 스위치가 꺼진 진짜 Server와 같다.
 */
let minimumVersion = null;
/** 값 답을 붙잡아 두는 약속이다. 불러오는 중 화면을 볼 때만 `/__hold`로 켠다. */
let held = null;
/** 옛 서버 흉내다. `/__old?on=1`은 공고 기록과 오늘 목록 주소가 없는 서버(404), `/__old?on=include`는 덧붙인 칸을 모르는 서버(400)다. */
let oldServer = null;
/** 값을 못 주는 서버를 흉내 낼 때 쓰는 공고번호와, 고쳐진 뒤 대신 답할 공고다(값이 있는 공고, 값이 없는 공고). 못 줄 때의 답에 요청 번호가 실린다. */
const FAILING_BID_NOS = new Map([["E261204-702499-0", "E261204-702470-0"], ["E261204-702498-0", "E261204-702473-0"]]);
/** 이 공고의 기록은 값보다 늦게 온다. 값이 먼저 그려진 뒤 판이 갈리는 순서를 볼 때 쓴다. */
const LATE_NOTICE_BID_NO = "E261204-702498-0";
const LATE_NOTICE_MS = 600;
/** `/__heal?on=1`이면 그 공고도 값을 준다. 다시 시도가 끝까지 이어지는지 볼 때만 켠다. */
let healed = false;

function readBody(request) {
  return new Promise((resolve) => {
    let text = "";
    request.setEncoding("utf8");
    request.on("data", (chunk) => (text += chunk));
    request.on("end", () => resolve(text));
  });
}

function json(response, status, body) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }).end(JSON.stringify(body));
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", "http://127.0.0.1");
  const signedIn = (request.headers.cookie ?? "").split(/;\s*/u).includes(`${COOKIE}=1`);
  if (url.pathname === "/health") return void response.writeHead(200).end("ok");
  if (url.pathname === "/__requests") return json(response, 200, received);
  if (url.pathname === "/__minimum") {
    minimumVersion = url.searchParams.get("version") || null;
    return json(response, 200, { minimumVersion });
  }
  if (url.pathname === compatibilityOperation.openApiPath) {
    const query = compatibilityOperation.querySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!query.success) return json(response, 400, { type: "about:blank", title: "Bad Request", status: 400, code: "VALIDATION_FAILED" });
    const blocked = minimumVersion !== null && compareExtensionVersions(query.data.version, minimumVersion) < 0;
    return json(response, 200, compatibilityOperation.successResponses[200].schema.parse({
      verdict: blocked ? "update-required" : "supported",
      minimumVersion,
    }));
  }
  if (url.pathname === "/__pass") {
    // 값 없이 부르면 기본 이용권으로 되돌린다.
    const state = url.searchParams.get("state");
    if (state === null) {
      pass = ACTIVE_PASS;
      return json(response, 200, { pass });
    }
    const expiresOn = url.searchParams.get("expiresOn");
    const next = state === "none" ? { state } : state === "ended" ? { state, expiresOn } : { state, expiresOn, endingSoon: url.searchParams.get("endingSoon") === "1" };
    pass = readinessOperation.successResponses[200].schema.parse({ businesses: [], pass: next }).pass;
    return json(response, 200, { pass });
  }
  if (url.pathname === "/__old") {
    const on = url.searchParams.get("on");
    oldServer = on === "1" ? "missing" : on === "include" ? "include" : null;
    return json(response, 200, { oldServer });
  }
  if (url.pathname === "/__firms") {
    // 사업장이 1·3·10·14곳인 계정으로 바꾼다. 수를 주지 않으면 기본 계정이다.
    account = accountOf(Number(url.searchParams.get("count"))) ?? DEFAULT_ACCOUNT;
    return json(response, 200, { businesses: account.businesses.businesses.length });
  }
  if (url.pathname === "/__heal") {
    healed = url.searchParams.get("on") === "1";
    return json(response, 200, { healed });
  }
  if (url.pathname === "/__hold") {
    held?.release();
    held = null;
    if (url.searchParams.get("on") === "1") {
      let release = () => undefined;
      held = { until: new Promise((resolve) => (release = resolve)), release: () => release() };
    }
    return json(response, 200, { held: held !== null });
  }
  if (url.pathname === "/__reset") {
    oldServer = null;
    account = DEFAULT_ACCOUNT;
    healed = false;
    held?.release();
    held = null;
    received.length = 0;
    minimumVersion = null;
    pass = ACTIVE_PASS;
    return json(response, 200, { ok: true });
  }
  // 사이트 로그인·로그아웃 흉내다. 진짜 사이트처럼 HttpOnly·SameSite=Lax 세션 쿠키를 심는다 — 확장이 이 쿠키를 실어 보내는지를 본다.
  if (url.pathname === "/login" || url.pathname === "/logout") {
    const value = url.pathname === "/login" ? `${COOKIE}=1; Path=/; HttpOnly; SameSite=Lax` : `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
    return void response.writeHead(200, { "set-cookie": value, "content-type": "text/html; charset=utf-8" }).end("<!doctype html><title>사이트</title><p>사이트</p>");
  }
  // 사이트의 `eaT에서 열기` 자리다(ADR 0143).
  if (url.pathname === "/eat-open") return void response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(FAKE_SITE_OPEN_PAGE);
  if (url.pathname === "/" || url.pathname === "/help" || url.pathname === "/setup" || url.pathname === "/account" || url.pathname === "/work" || /^\/auctions\/[1-9][0-9]*$/u.test(url.pathname)) {
    return void response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end("<!doctype html><title>사이트</title><p>사이트</p>");
  }

  const observationPath = OBSERVATION_PATH.exec(url.pathname);
  if (request.method === "POST" && observationPath !== null) {
    const text = await readBody(request);
    const origin = request.headers.origin ?? null;
    let body = null;
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
    received.push({ path: url.pathname, search: url.search, signedIn, method: "POST", origin, body });
    // 진짜 Server의 Origin 검사(ADR 0032 §9)와 같다. 확장 id가 고정돼 있지 않으면 여기서 막힌다.
    if (origin !== EXTENSION_ORIGIN) return json(response, 403, { type: "about:blank", title: "Forbidden", status: 403, code: "FORBIDDEN" });
    if (!signedIn) return json(response, 401, { type: "about:blank", title: "Unauthorized", status: 401, code: "UNAUTHENTICATED" });
    if (!observationOperation.bodySchema.safeParse(body).success) {
      return json(response, 400, { type: "about:blank", title: "Bad Request", status: 400, code: "VALIDATION_FAILED" });
    }
    return json(response, 200, RECORDED);
  }
  received.push({ path: url.pathname, search: url.search, signedIn });
  if (url.pathname === sessionOperation.openApiPath) return json(response, 200, signedIn ? ACTIVE_SESSION : SIGNED_OUT_SESSION);
  if (!signedIn) return json(response, 401, { type: "about:blank", title: "Unauthorized", status: 401, code: "UNAUTHENTICATED" });
  if (url.pathname === businessesOperation.openApiPath) return json(response, 200, account.businesses);
  if (url.pathname === readinessOperation.openApiPath) return json(response, 200, { businesses: [], pass });
  if (url.pathname === panelTodayOperation.openApiPath && oldServer !== "missing") return json(response, 200, account.today);
  const include = url.searchParams.getAll("include");
  const asked = { ...Object.fromEntries(url.searchParams), ...(include.length === 0 ? {} : { include }) };
  const panelNotice = PANEL_NOTICE_PATH.exec(url.pathname);
  if (panelNotice !== null && oldServer !== "missing") {
    const query = panelNoticeOperation.querySchema.safeParse(asked);
    if (!query.success || (oldServer === "include" && include.length > 0)) return json(response, 400, { type: "about:blank", title: "Bad Request", status: 400, code: "VALIDATION_FAILED" });
    if (query.data.bidNo === LATE_NOTICE_BID_NO) await new Promise((resolve) => setTimeout(resolve, LATE_NOTICE_MS));
    return json(response, 200, noticeAnswer(account.notice(panelNotice[1], FAILING_BID_NOS.get(query.data.bidNo) ?? query.data.bidNo), include));
  }
  const bidValue = BID_VALUE_PATH.exec(url.pathname);
  if (bidValue !== null) {
    const query = bidValueOperation.querySchema.safeParse(asked);
    if (!query.success) return json(response, 400, { type: "about:blank", title: "Bad Request", status: 400, code: "VALIDATION_FAILED" });
    if (held !== null) await held.until;
    if (FAILING_BID_NOS.has(query.data.bidNo) && !healed) {
      return json(response, 503, { type: "https://eatbid.net/problems/dependency", title: "서버 오류", status: 503, code: "DEPENDENCY_UNAVAILABLE", requestId: "3f9a-21c7" });
    }
    const found = account.value(bidValue[1], FAILING_BID_NOS.get(query.data.bidNo) ?? query.data.bidNo) ?? NOT_FOUND;
    const answer = found.state !== "valued" || pass.state === "active" ? found : { ...found, value: { state: "no-pass" } };
    // 진짜 Server처럼 공고명은 `include=auction-context`를 요청할 때만 싣는다(#982).
    if (answer.auction === undefined || query.data.include?.includes("auction-context")) return json(response, 200, answer);
    const { title: _title, ...auction } = answer.auction;
    return json(response, 200, { ...answer, auction });
  }
  json(response, 404, { type: "about:blank", title: "Not Found", status: 404, code: "NOT_FOUND" });
});

server.listen(Number.parseInt(E2E_FAKE_SERVER_PORT, 10), "127.0.0.1", () => console.log(`가짜 Server가 http://127.0.0.1:${E2E_FAKE_SERVER_PORT} 에서 열렸습니다.`));
