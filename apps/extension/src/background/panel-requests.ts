/**
 * @module 책임: 사이드 패널이 background에 보내는 요청(Server 여섯 부르기, 사이트 화면·도움말 열기)을 받고 확인해 처리하는 background 칸의
 * 메시지 경계를 소유한다.
 */
import { myBusinessBidValueV1Operations, myBusinessEatObservationV1Operations } from '@eatbid/contracts/api/v1/me';
import { z } from 'zod';

import type { ServerClient, ServerResult } from './server-client';

const bidValueOperation = myBusinessBidValueV1Operations.getMyBusinessBidValue;
const observationOperation = myBusinessEatObservationV1Operations.recordMyBusinessEatObservation;

/**
 * 패널 진입점이 보내는 요청의 모양이다. 경계에서 다시 확인한다 — 어긋난 요청은 Server에 보내지 않는다. 사업자번호는 사이트 등록
 * 화면을 열 때만 받고 Server 요청에는 싣지 않는다(맞추기는 패널이 등록 목록으로 한다).
 */
const panelRequestSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('eatbid:compatibility') }),
  z.strictObject({ type: z.literal('eatbid:session') }),
  z.strictObject({ type: z.literal('eatbid:businesses') }),
  z.strictObject({ type: z.literal('eatbid:readiness') }),
  z.strictObject({
    type: z.literal('eatbid:bid-value'),
    businessId: bidValueOperation.pathSchema.shape.businessId,
    bidNo: bidValueOperation.querySchema.shape.bidNo,
  }),
  // 관측 본문은 계약 schema로 다시 확인한다. 꼴이 어긋난 본문(원문·사업자번호가 섞인 것)은 Server로 나가지 않는다.
  z.strictObject({
    type: z.literal('eatbid:eat-observation'),
    businessId: observationOperation.pathSchema.shape.businessId,
    observation: observationOperation.bodySchema,
  }),
  z.strictObject({
    type: z.literal('eatbid:open-site'),
    page: z.enum(['login', 'setup', 'home']),
    businessNumber: z.string().regex(/^[0-9]{10}$/u).optional(),
  }),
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

/**
 * 사이트에서 여는 화면이다. 로그인은 사이트 로그인(Google)을 그대로 쓰고, 등록은 사이트 설정 화면에서만 한다 — 확장에는 등록 화면이
 * 없다(#270 결정). 등록 화면에 넘기는 사업자번호는 주소의 `#` 뒤에 둔다. `#` 뒤는 서버로 가지 않아 서버 로그·복귀 경로(`next`)에
 * 남지 않는다(ADR 0032 §9: 사업자번호를 query로 옮기지 않는다).
 */
export function sitePageUrl(siteOrigin: string, request: Extract<PanelRequest, { type: 'eatbid:open-site' }>): string {
  const path = request.page === 'login' ? '/login' : request.page === 'setup' ? '/setup' : '/';
  const url = new URL(path, siteOrigin);
  if (request.page === 'setup' && request.businessNumber !== undefined) url.hash = `business-number=${request.businessNumber}`;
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
function serverCall(client: ServerClient, request: Exclude<PanelRequest, { type: 'eatbid:open-site' | 'eatbid:open-help' }>): Promise<ServerResult> {
  switch (request.type) {
    case 'eatbid:compatibility': return client.compatibility();
    case 'eatbid:session': return client.session();
    case 'eatbid:businesses': return client.businesses();
    case 'eatbid:readiness': return client.readiness();
    case 'eatbid:eat-observation': return client.recordEatObservation(request.businessId, request.observation);
    case 'eatbid:bid-value': return client.bidValue(request.businessId, request.bidNo);
  }
}

export function registerPanelRequests(host: PanelRequestHost, client: ServerClient, siteOrigin: string): void {
  const extensionOrigin = host.runtime.getURL('/');
  host.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (sender.url === undefined || !sender.url.startsWith(extensionOrigin)) return undefined;
    const parsed = panelRequestSchema.safeParse(message);
    if (!parsed.success) return undefined;
    const request = parsed.data;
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
