/**
 * @module 책임: 사이드 패널이 크롬에 묻고 부탁하는 길(지금 탭의 eaT 읽기·금액 넣기, 클립보드 복사, background를 거친 Server 요청, 다시 모을 때의 신호)을 크롬
 * API의 최소 모양 위에 세워 `PanelPorts`로 내는 panel 칸의 연결부를 소유한다.
 */
import { EAT_AMOUNT_CHANGED, EAT_PAGE_CHANGED, FILL_EAT_AMOUNT, READ_EAT_PAGE } from '../judge/eat-page-messages';
import type { ServerResult } from '../judge/server-facts';
import type { PanelPorts } from './controller';
import { panelPresence, type PanelPresenceHost } from './panel-presence';

/**
 * background 요청 이름이다. background 칸은 judge를 부를 수 없어 background/panel-requests.ts가 같은 글자를 따로 들고 있다 —
 * 어긋나면 패널이 답을 못 받으므로 e2e가 값이 보이는지로 잡는다.
 */
type BackgroundRequest =
  | { readonly type: 'eatbid:compatibility' }
  | { readonly type: 'eatbid:session' }
  | { readonly type: 'eatbid:renew-sign-in' }
  | { readonly type: 'eatbid:businesses' }
  | { readonly type: 'eatbid:bid-value'; readonly businessId: string; readonly bidNo: string }
  | { readonly type: 'eatbid:readiness' }
  | { readonly type: 'eatbid:panel-notice'; readonly businessId: string; readonly bidNo: string; readonly recentYear: boolean }
  | { readonly type: 'eatbid:panel-today' }
  | { readonly type: 'eatbid:eat-observation'; readonly businessId: string; readonly observation: unknown }
  | { readonly type: 'eatbid:open-site'; readonly page: 'login' | 'setup' | 'account'; readonly businessNumber?: string }
  | { readonly type: 'eatbid:open-help'; readonly anchor: string }
  | ({ readonly type: 'eatbid:open-work' } & Parameters<PanelPorts['openWork']>[0]);

/** 이 모듈이 쓰는 크롬 API의 최소 모양이다. 시험에서 가짜를 넣을 수 있게 전역 대신 인자로 받는다. */
export interface PanelBrowserHost {
  readonly runtime: PanelPresenceHost['runtime'] & {
    sendMessage(message: unknown): Promise<unknown>;
    onMessage: { addListener(listener: (message: unknown, sender: { readonly tab?: { readonly id?: number } }) => void): void };
  };
  readonly tabs: PanelPresenceHost['tabs'] & {
    query(filter: { active: true; currentWindow: true }): Promise<readonly { readonly id?: number; readonly windowId?: number }[]>;
    sendMessage(tabId: number, message: unknown): Promise<unknown>;
    onActivated: { addListener(listener: (active: { readonly windowId: number }) => void): void };
    onUpdated: { addListener(listener: (tabId: number, change: { readonly status?: string }) => void): void };
  };
  readonly windows: {
    onFocusChanged: { addListener(listener: (windowId: number) => void): void };
  };
}

function serverResult(value: unknown): ServerResult {
  if (typeof value === 'object' && value !== null && typeof (value as { status?: unknown }).status === 'number') {
    return { status: (value as { status: number }).status, body: (value as { body?: unknown }).body };
  }
  return { status: 0, body: null };
}

/** 클립보드 쓰기의 최소 모양이다. 패널 문서의 `navigator.clipboard`를 넘긴다. */
export interface PanelClipboard {
  writeText(text: string): Promise<void>;
}

function messageType(message: unknown): unknown {
  return typeof message === 'object' && message !== null ? (message as { type?: unknown }).type : undefined;
}

export function browserPanelPorts(host: PanelBrowserHost, document: Document, clipboard: PanelClipboard): PanelPorts {
  // 패널 주소가 읽을 탭을 정하면 그 탭을 읽는다. e2e는 패널을 사이드 패널이 아닌 보통 탭으로 열어서(Playwright는 툴바 단추를 못
  // 누른다) "지금 탭"이 패널 자신이 되기 때문이다. 읽는 것은 같은 읽기 하나라 사용자가 이 주소로 얻는 것이 더 없다.
  const named = Number.parseInt(new URLSearchParams(document.location.search).get('tab') ?? '', 10);
  const namedTab = Number.isSafeInteger(named) && named > 0 ? named : undefined;
  const ask = (request: BackgroundRequest) => host.runtime.sendMessage(request).then(serverResult, () => serverResult(null));
  /** 패널이 있는 창의 앞 탭이다. */
  const frontTab = async () => (await host.tabs.query({ active: true, currentWindow: true }))[0];
  /** 패널이 보고 있는 탭이다. 사이드 패널은 창마다 하나라 그 창의 앞 탭이다. */
  const viewedTab = async () => namedTab ?? (await frontTab())?.id;
  // 크롬이 사이드 패널 자리에 다른 패널을 보이면 우리 문서는 숨은 채 남을 수 있다. 그동안은 열려 있는 것으로 치지 않는다. 사이드 패널 문서는
  // `hidden`으로 시작해 조금 뒤에야 보인다는 신호를 받는다. 그 신호가 늦거나 빠지면 단추가 패널과 함께 남으므로, 지금 상태가 아니라 숨었다는
  // 신호를 받은 때만 숨은 것으로 본다.
  let covered = false;
  const joinViewedTab = panelPresence(host, async () => {
    const tabId = await viewedTab();
    return covered ? undefined : tabId;
  });
  const toEatTab = async (message: unknown) => {
    const tabId = await viewedTab();
    if (tabId === undefined) return null;
    return host.tabs.sendMessage(tabId, message).catch(() => null);
  };
  /**
   * 크롬은 모든 탭의 로딩과 모든 eaT 탭의 알림을 패널에 보낸다. 보고 있는 탭의 것만 따른다 — 뒤에서 연 탭 때문에 값이 불러오는 중으로
   * 돌아가고 Server에 다시 묻지 않게 한다. 확인하는 사이 탭을 옮기면 `onActivated`가 따로 다시 모은다.
   */
  const whenViewed = (tabId: number | undefined, listener: () => void) => {
    if (tabId === undefined) return;
    void viewedTab().then((viewed) => {
      if (viewed === tabId) listener();
    }, () => undefined);
  };
  /** 창 신호도 모든 창의 것이 온다. 패널이 있는 창의 것만 따른다. */
  const whenOwnWindow = (windowId: number, listener: () => void) => {
    void frontTab().then((front) => {
      if (front?.windowId === windowId) listener();
    }, () => undefined);
  };
  return {
    // eaT가 아닌 탭에는 content script가 없어 sendMessage가 실패한다. 그것은 "eaT에 로그인 안 됨"과 같은 화면이다.
    readEatPage: () => toEatTab({ type: READ_EAT_PAGE }),
    // 사용자가 단추를 누를 때만 부른다. 지금 탭에 보내고, 그 탭의 content script가 공고번호를 다시 맞춘다.
    fillEatAmount: (order) => toEatTab({ type: FILL_EAT_AMOUNT, bidNo: order.bidNo, amount: order.amount }),
    copyText: (text) => clipboard.writeText(text),
    compatibility: () => ask({ type: 'eatbid:compatibility' }),
    session: () => ask({ type: 'eatbid:session' }),
    businesses: () => ask({ type: 'eatbid:businesses' }),
    bidValue: (businessId, bidNo) => ask({ type: 'eatbid:bid-value', businessId, bidNo }),
    readiness: () => ask({ type: 'eatbid:readiness' }),
    panelNotice: (businessId, bidNo, recentYear) => ask({ type: 'eatbid:panel-notice', businessId, bidNo, recentYear }),
    panelToday: () => ask({ type: 'eatbid:panel-today' }),
    recordEatObservation: (businessId, observation) => ask({ type: 'eatbid:eat-observation', businessId, observation }),
    // 글자는 background/self-update.ts의 SELF_UPDATE와 같다. 답은 `{ status }`이고, 이미 받아 둔 새 버전이면 답 없이 다시 뜬다.
    updateExtension: () => host.runtime.sendMessage({ type: 'eatbid:update' }).then(
      (answer) => (typeof answer === 'object' && answer !== null ? (answer as { status?: unknown }).status : undefined),
    ),
    renewSignIn: () => {
      void host.runtime.sendMessage({ type: 'eatbid:renew-sign-in' } satisfies BackgroundRequest).catch(() => undefined);
    },
    openSite: (page, businessNumber) => {
      void host.runtime.sendMessage({ type: 'eatbid:open-site', page, ...(businessNumber === undefined ? {} : { businessNumber }) }).catch(() => undefined);
    },
    openWork: (target) => {
      void host.runtime.sendMessage({ type: 'eatbid:open-work', ...target } satisfies BackgroundRequest).catch(() => undefined);
    },
    openHelp: (anchor) => {
      void host.runtime.sendMessage({ type: 'eatbid:open-help', anchor } satisfies BackgroundRequest).catch(() => undefined);
    },
    onRefresh(refresh) {
      // 다시 모을 때의 신호는 보고 있는 탭이나 그 탭의 화면이 바뀌었다는 신호이기도 하다. 그때마다 통로도 그 탭에 맞춘다.
      const listener = () => {
        joinViewedTab();
        refresh();
      };
      joinViewedTab();
      host.runtime.onMessage.addListener((message, sender) => {
        if (messageType(message) === EAT_PAGE_CHANGED) whenViewed(sender.tab?.id, listener);
      });
      host.tabs.onActivated.addListener(({ windowId }) => whenOwnWindow(windowId, listener));
      host.tabs.onUpdated.addListener((tabId, change) => {
        if (change.status === 'complete') whenViewed(tabId, listener);
      });
      // 사이트에서 로그인하고 돌아오면 패널이 다시 보인다. 그때 세션부터 다시 묻는다.
      document.addEventListener('visibilitychange', () => {
        covered = document.visibilityState !== 'visible';
        if (covered) joinViewedTab();
        else listener();
      });
    },
    onReturn(listener) {
      host.windows.onFocusChanged.addListener((windowId) => whenOwnWindow(windowId, listener));
    },
    onAmountChange(listener) {
      host.runtime.onMessage.addListener((message, sender) => {
        if (messageType(message) === EAT_AMOUNT_CHANGED) whenViewed(sender.tab?.id, listener);
      });
    },
  };
}
