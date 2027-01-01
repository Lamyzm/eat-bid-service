/** @module 책임: 확장을 처음 설치했을 때 한 번만 사이트의 안내 화면을 새 탭으로 여는 background 칸의 설정을 소유한다(ADR 0096 결정 4). */
import { HELP_GUIDE_ANCHORS } from '@eatbid/state-words';

import { helpPageUrl } from './panel-requests';

/** 이 모듈이 쓰는 크롬 API의 최소 모양이다. 시험에서 가짜를 넣을 수 있게 전역 대신 인자로 받는다. */
export interface FirstInstallHost {
  readonly runtime: {
    onInstalled: { addListener(listener: (details: { readonly reason: string }) => void): void };
  };
  readonly tabs: { create(properties: { url: string }): Promise<unknown> };
}

/**
 * 크롬은 확장이 갱신될 때(`update`)와 크롬이 갱신될 때(`chrome_update`)도 같은 신호를 준다. 그때마다 탭이 열리면 eaT에서 투찰하던 화면을
 * 가리므로 `install`만 따른다. 브라우저를 다시 켜는 것은 이 신호를 내지 않는다.
 */
export function registerFirstInstall(host: FirstInstallHost, siteOrigin: string): void {
  host.runtime.onInstalled.addListener(({ reason }) => {
    if (reason !== 'install') return;
    void host.tabs.create({ url: helpPageUrl(siteOrigin, HELP_GUIDE_ANCHORS.openPanel) });
  });
}
