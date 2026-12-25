/**
 * @module 책임: eatbid 사이트가 확장에 거는 말(`externally_connectable`)을 받는 background 칸의 경계를 소유한다(ADR 0143). 누가 보냈는지와
 * 모양을 확인하고, 확장이 있는지와 공고 열기 둘에만 답한다.
 *
 * 이 통로로 나가는 것은 확장 버전, 할 수 있는 일의 이름, 열렸는지와 못 연 까닭뿐이다. eaT에서 읽은 값·로그인 상태·Server 응답은 싣지 않는다.
 */
import {
  OPEN_NOTICE_CAPABILITY,
  siteExtensionRequestSchema,
  type ExtensionPresenceReply,
  type OpenNoticeReply,
} from '@eatbid/contracts/site-extension';

import type { NoticeTabs } from './notice-tabs';

interface SiteSender {
  readonly url?: string | undefined;
  readonly frameId?: number | undefined;
  readonly tab?: { readonly windowId?: number | undefined; readonly index?: number | undefined; readonly incognito?: boolean | undefined } | undefined;
}

type SiteReply = ExtensionPresenceReply | OpenNoticeReply;

/** 이 모듈이 쓰는 크롬 API의 최소 모양이다. 시험에서 가짜를 넣을 수 있게 전역 대신 인자로 받는다. */
export interface SiteChannelHost {
  readonly runtime: {
    getManifest(): { readonly version: string };
    onMessageExternal: {
      addListener(listener: (message: unknown, sender: SiteSender, sendResponse: (reply: SiteReply) => void) => boolean | undefined): void;
    };
  };
}

function originOf(url: string | undefined): string | null {
  try {
    return url === undefined ? null : new URL(url).origin;
  } catch {
    return null;
  }
}

/**
 * manifest가 이미 사이트 밖을 막지만 여기서 한 번 더 본다. match pattern은 port를 적지 않으면 모든 port를 받는 등 origin과 뜻이 다르고, 다른
 * 사이트에 끼운 frame에서 온 말도 받지 않아야 해서다. 다른 확장은 manifest에 `ids`가 없어 말을 걸지 못한다.
 */
function fromSite(sender: SiteSender, siteOrigin: string): boolean {
  return originOf(sender.url) === siteOrigin && sender.frameId === 0 && sender.tab !== undefined;
}

/**
 * service worker가 깨어날 때마다 처음부터 등록한다. 크롬은 사이트가 말을 걸면 잠든 worker를 깨우고, 첫 실행에서 바로 붙은 listener에만 그 말을
 * 건넨다. 그래서 이 함수는 기다리는 일 없이 바로 불러야 한다.
 */
export function registerSiteChannel(host: SiteChannelHost, siteOrigin: string, tabs: NoticeTabs, newOrderId: () => string): void {
  // 같은 공고를 열고 있으면 그 일에 함께 답한다. 연달아 눌러도 탭이나 창이 늘지 않는다.
  const opening = new Map<string, Promise<OpenNoticeReply>>();
  host.runtime.onMessageExternal.addListener((message, sender, sendResponse) => {
    if (!fromSite(sender, siteOrigin)) return undefined;
    const parsed = siteExtensionRequestSchema.safeParse(message);
    if (!parsed.success) {
      sendResponse({ ok: false, reason: 'bad-request' });
      return undefined;
    }
    if (parsed.data.type === 'eatbid:presence') {
      sendResponse({ version: host.runtime.getManifest().version, can: [OPEN_NOTICE_CAPABILITY] });
      return undefined;
    }
    const incognito = sender.tab?.incognito ?? false;
    const { externalBidId } = parsed.data;
    // 시크릿 창과 보통 창은 eaT 로그인이 따로라 한 일로 합치지 않는다.
    const key = `${incognito}:${externalBidId}`;
    const current = opening.get(key) ?? tabs
      .open(externalBidId, newOrderId(), { windowId: sender.tab?.windowId, index: sender.tab?.index, incognito })
      .catch((): OpenNoticeReply => ({ ok: false, reason: 'eat-not-ready' }))
      .finally(() => opening.delete(key));
    opening.set(key, current);
    void current.then(sendResponse);
    // 답을 나중에 보낸다고 크롬에 알린다.
    return true;
  });
}
