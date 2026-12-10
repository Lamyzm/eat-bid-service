/**
 * @module 책임: 서버가 이 확장 버전을 더 받지 않을 때(#488) 사용자가 패널의 업데이트 단추를 누르면 웹 스토어의 새 버전을 받아 바로
 * 적용하는 background 칸의 자기 갱신을 소유한다.
 *
 * 크롬은 스토어 확장을 몇 시간마다 스스로 갱신하지만, 받은 새 버전은 확장이 쉴 때에야 적용한다. 막힌 패널 앞의 사장님에게 그 몇 시간은
 * 값이 안 나오는 시간이라 단추로 당긴다. 단추 없이 새 버전이 오자마자 다시 띄우지는 않는다 — 다시 띄우면 열린 패널이 닫히고 eaT 화면의
 * 읽기가 끊겨, 막히지 않은 사용자의 투찰 도중을 흔든다.
 */

/** 이 모듈이 쓰는 크롬 API의 최소 모양이다. 시험에서 가짜를 넣을 수 있게 전역 대신 인자로 받는다. */
export interface SelfUpdateHost {
  readonly runtime: {
    getURL(path: '/'): string;
    requestUpdateCheck(): Promise<{ readonly status: string }>;
    reload(): void;
    onUpdateAvailable: { addListener(listener: () => void): void };
    onMessage: {
      addListener(
        listener: (message: unknown, sender: { readonly url?: string }, sendResponse: (response: { readonly status: string }) => void) => boolean | undefined,
      ): void;
    };
  };
}

export const SELF_UPDATE = 'eatbid:update';

export function registerSelfUpdate(host: SelfUpdateHost): void {
  const extensionOrigin = host.runtime.getURL('/');
  let wanted = false;
  let downloaded = false;
  host.runtime.onUpdateAvailable.addListener(() => {
    downloaded = true;
    if (wanted) host.runtime.reload();
  });
  host.runtime.onMessage.addListener((message, sender, sendResponse) => {
    // 패널 자신만 부른다. eaT 화면 쪽 content script가 확장을 다시 띄우게 두지 않는다.
    if (sender.url === undefined || !sender.url.startsWith(extensionOrigin)) return undefined;
    if (typeof message !== 'object' || message === null || (message as { type?: unknown }).type !== SELF_UPDATE) return undefined;
    wanted = true;
    // 단추를 누르기 전에 이미 받아 둔 새 버전은 확인을 다시 기다리지 않고 바로 적용한다.
    if (downloaded) {
      host.runtime.reload();
      return undefined;
    }
    void host.runtime.requestUpdateCheck().then(
      (result) => sendResponse({ status: result.status }),
      () => sendResponse({ status: 'failed' }),
    );
    return true;
  });
}
