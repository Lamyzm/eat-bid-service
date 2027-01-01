/**
 * @module 책임: 패널이 열려 있다는 것을 지금 보고 있는 eaT 탭에 알리는 통로를 이어 두는 panel 칸의 연결을 소유한다. eaT 화면은 통로가 이어진 동안
 * `eatbid 열기` 단추를 숨긴다(ADR 0155).
 */
import { PANEL_PRESENCE } from '../judge/eat-page-messages';

interface PresencePort {
  disconnect(): void;
  readonly onDisconnect: { addListener(listener: () => void): void };
}

/** 이 모듈이 쓰는 크롬 API의 최소 모양이다. 시험에서 가짜를 넣을 수 있게 전역 대신 인자로 받는다. */
export interface PanelPresenceHost {
  readonly runtime: { readonly lastError?: unknown };
  readonly tabs: { connect(tabId: number, options: { name: string }): PresencePort };
}

/**
 * 돌려준 함수를 부를 때마다 보고 있는 탭에 통로가 이어져 있는지 확인한다. 패널이 닫히면 크롬이 통로를 끊으므로 닫힘을 따로 알리지 않는다.
 */
export function panelPresence(host: PanelPresenceHost, viewedTab: () => Promise<number | undefined>): () => void {
  let joined: { readonly tabId: number; readonly port: PresencePort } | undefined;
  return () => {
    void viewedTab().then((tabId) => {
      if (joined?.tabId === tabId) return;
      joined?.port.disconnect();
      joined = undefined;
      if (tabId === undefined) return;
      const line = { tabId, port: host.tabs.connect(tabId, { name: PANEL_PRESENCE }) };
      joined = line;
      line.port.onDisconnect.addListener(() => {
        // eaT가 아닌 탭에는 받는 곳이 없어 바로 끊긴다. 까닭을 읽어 두지 않으면 크롬이 확장 오류로 남긴다.
        void host.runtime.lastError;
        if (joined === line) joined = undefined;
      });
    }, () => undefined);
  };
}
