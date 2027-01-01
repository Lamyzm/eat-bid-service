/**
 * @module 책임: 사이드 패널이 background에 보내는 요청(Server 여덟 부르기, 사이트 로그인 연장, 사이트 화면·도움말 열기)을 받고 확인해 처리하는 background 칸의
 * 메시지 경계를 소유한다.
 */
import { myBusinessBidValueV1Operations, myBusinessEatObservationV1Operations, myPanelNoticeV1Operations } from '@eatbid/contracts/api/v1/me';
import { z } from 'zod';

import type { ServerClient, ServerResult } from './server-client';

const bidValueOperation = myBusinessBidValueV1Operations.getMyBusinessBidValue;
const panelNoticeOperation = myPanelNoticeV1Operations.getMyPanelNotice;
const observationOperation = myBusinessEatObservationV1Operations.recordMyBusinessEatObservation;

/** 공고 id는 우리 양의 정수 id 글자다. 경로 한 칸에만 끼우므로 숫자 밖 글자(`/`·`..`)는 받지 않는다. */
const AUCTION_ID = z.string().regex(/^[1-9][0-9]{0,18}$/u);

/**
 * 패널 진입점이 보내는 요청의 모양이다. 경계에서 다시 확인한다 — 어긋난 요청은 Server에 보내지 않는다. 사업자번호는 사이트 등록
 * 화면을 열 때만 받고 Server 요청에는 싣지 않는다(맞추기는 패널이 등록 목록으로 한다).
 */
const panelRequestSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('eatbid:compatibility') }),
  z.strictObject({ type: z.literal('eatbid:session') }),
  z.strictObject({ type: z.literal('eatbid:renew-sign-in') }),
  z.strictObject({ type: z.literal('eatbid:businesses') }),
  z.strictObject({ type: z.literal('eatbid:readiness') }),
  z.strictObject({
    type: z.literal('eatbid:bid-value'),
    businessId: bidValueOperation.pathSchema.shape.businessId,
    bidNo: bidValueOperation.querySchema.shape.bidNo,
  }),
  z.strictObject({
    type: z.literal('eatbid:panel-notice'),
    businessId: panelNoticeOperation.pathSchema.shape.businessId,
    bidNo: panelNoticeOperation.querySchema.shape.bidNo,
    recentYear: z.boolean(),
  }),
  z.strictObject({ type: z.literal('eatbid:panel-today') }),
  // 관측 본문은 계약 schema로 다시 확인한다. 꼴이 어긋난 본문(원문·사업자번호가 섞인 것)은 Server로 나가지 않는다.
  z.strictObject({
    type: z.literal('eatbid:eat-observation'),
    businessId: observationOperation.pathSchema.shape.businessId,
    observation: observationOperation.bodySchema,
  }),
  z.strictObject({
    type: z.literal('eatbid:open-site'),
    page: z.enum(['login', 'setup', 'account']),
    businessNumber: z.string().regex(/^[0-9]{10}$/u).optional(),
  }),
  // 사이트의 공고 상세와 넣을 공고 목록이다(#982). 공고는 우리 숫자 id로만 가리킨다 — 공고번호 글자를 주소에 싣지 않는다(AGENTS 2).
  z.discriminatedUnion('page', [
    z.strictObject({
      type: z.literal('eatbid:open-work'),
      page: z.literal('auction'),
      auctionId: AUCTION_ID,
      businessId: bidValueOperation.pathSchema.shape.businessId.optional(),
    }),
    z.strictObject({ type: z.literal('eatbid:open-work'), page: z.literal('work') }),
  ]),
  // 도움말 글 이름은 소문자·하이픈만 받는다. 주소의 `#` 뒤에만 붙으므로 다른 경로나 query로 새지 않는다.
  z.strictObject({ type: z.literal('eatbid:open-help'), anchor: z.string().regex(/^[a-z]+(?:-[a-z]+)*$/u).max(64) }),
]);

export type PanelRequest = z.infer<typeof panelRequestSchema>;

/** 이 모듈이 쓰는 크롬 API의 최소 모양이다. 시험에서 가짜를 넣을 수 있게 전역 대신 인자로 받는다. */
export interface PanelRequestHost {
  readonly runtime: {
    getURL(path: '/'): string;
    onMessage: {
      addListener(
        listener: (message: unknown, sender: { readonly url?: string }, sendResponse: (response: ServerResult | null) => void) => boolean | undefined,
      ): void;
    };
  };
  readonly tabs: { create(properties: { url: string }): Promise<unknown> };
}

/** `account`는 패널의 `사이트에서 로그아웃`이 연다. `/`는 누구에게나 랜딩이라 로그아웃 단추가 없어, 계정 메뉴가 있는 화면으로 보낸다(#1269). */
const SITE_PAGE_PATHS = { login: '/login', setup: '/setup', account: '/account' } as const satisfies Record<
  Extract<PanelRequest, { type: 'eatbid:open-site' }>['page'],
  string
>;

/**
 * 사이트에서 여는 화면이다. 로그인은 사이트 로그인(Google)을 그대로 쓰고, 등록은 사이트 설정 화면에서만 한다 — 확장에는 등록 화면이
 * 없다(#270 결정). 등록 화면에 넘기는 사업자번호는 주소의 `#` 뒤에 둔다. `#` 뒤는 서버로 가지 않아 서버 로그·복귀 경로(`next`)에
 * 남지 않는다(ADR 0032 §9: 사업자번호를 query로 옮기지 않는다).
 */
export function sitePageUrl(siteOrigin: string, request: Extract<PanelRequest, { type: 'eatbid:open-site' }>): string {
  const url = new URL(SITE_PAGE_PATHS[request.page], siteOrigin);
  if (request.page === 'setup' && request.businessNumber !== undefined) url.hash = `business-number=${request.businessNumber}`;
  return url.toString();
}

/**
 * 사이트의 일 화면이다. 경로는 web `app/` route(`/auctions/[auctionId]`·`/work`)와 같다. 상세는 `biz`로 받은 사업장으로 열린다. 그 계정의 사업장이
 * 아니면 고르지 않은 것과 같다(web `standingOf`).
 */
export function workPageUrl(siteOrigin: string, request: Extract<PanelRequest, { type: 'eatbid:open-work' }>): string {
  if (request.page === 'work') return new URL('/work', siteOrigin).toString();
  const url = new URL(`/auctions/${request.auctionId}`, siteOrigin);
  if (request.businessId !== undefined) url.searchParams.set('biz', request.businessId);
  return url.toString();
}

/** 공개 도움말의 그 글이다. 표지 이름이 곧 글 id다(ADR 0096 결정 3). 로그인 없이 열린다. */
export function helpPageUrl(siteOrigin: string, anchor: string): string {
  const url = new URL('/help', siteOrigin);
  url.hash = anchor;
  return url.toString();
}

/**
 * 확장 자신의 페이지(사이드 패널)가 보낸 요청만 받는다. eaT 화면에 붙은 content script도 같은 runtime으로 메시지를 보낼 수 있는데,
 * 그 길로 Server 값을 묻게 두면 eaT 화면 쪽 코드가 우리 세션으로 요청하는 통로가 된다.
 */
function serverCall(
  client: ServerClient,
  request: Exclude<PanelRequest, { type: 'eatbid:open-site' | 'eatbid:open-help' | 'eatbid:open-work' }>,
): Promise<ServerResult | null> {
  switch (request.type) {
    case 'eatbid:compatibility': return client.compatibility();
    case 'eatbid:session': return client.session();
    // 답을 기다렸다 null을 준다. 먼저 답하면 크롬이 연장을 마치기 전에 service worker를 재울 수 있다.
    case 'eatbid:renew-sign-in': return client.renewSignIn();
    case 'eatbid:businesses': return client.businesses();
    case 'eatbid:readiness': return client.readiness();
    case 'eatbid:eat-observation': return client.recordEatObservation(request.businessId, request.observation);
    case 'eatbid:bid-value': return client.bidValue(request.businessId, request.bidNo);
    case 'eatbid:panel-notice': return client.panelNotice(request.businessId, request.bidNo, request.recentYear);
    case 'eatbid:panel-today': return client.panelToday();
  }
}

export function registerPanelRequests(host: PanelRequestHost, client: ServerClient, siteOrigin: string): void {
  const extensionOrigin = host.runtime.getURL('/');
  host.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (sender.url === undefined || !sender.url.startsWith(extensionOrigin)) return undefined;
    const parsed = panelRequestSchema.safeParse(message);
    if (!parsed.success) return undefined;
    const request = parsed.data;
    if (request.type === 'eatbid:open-work') {
      // 새 탭으로 연다. 탭 하나를 다시 쓰면 사장님이 그 탭에서 옮겨 간 화면(eaT에 치던 금액 포함)을 덮을 수 있다(#982 반증 리뷰).
      void host.tabs.create({ url: workPageUrl(siteOrigin, request) });
      sendResponse(null);
      return undefined;
    }
    if (request.type === 'eatbid:open-site' || request.type === 'eatbid:open-help') {
      void host.tabs.create({ url: request.type === 'eatbid:open-site' ? sitePageUrl(siteOrigin, request) : helpPageUrl(siteOrigin, request.anchor) });
      sendResponse(null);
      return undefined;
    }
    void serverCall(client, request).then(sendResponse);
    // 응답을 나중에 보낸다고 크롬에 알린다. 이 값이 없으면 통로가 먼저 닫혀 패널이 답을 받지 못한다.
    return true;
  });
}
