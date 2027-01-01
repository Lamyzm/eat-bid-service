/**
 * @module 책임: 사이드 패널을 여는 두 길(확장 단추 누르기, eaT 화면의 `eatbid 열기` 누르기)을 크롬 sidePanel에 잇는 background 칸의 설정을 소유한다.
 */
import { ASK_PANEL_DOOR, OPEN_PANEL } from '../judge/eat-page-messages';

/** 이 함수가 쓰는 sidePanel API의 최소 모양이다. 시험에서 가짜를 넣을 수 있게 전역 대신 인자로 받는다. */
export interface SidePanelHost {
  readonly sidePanel: {
    setPanelBehavior(behavior: { openPanelOnActionClick: boolean }): Promise<void>;
  };
}

/**
 * 패널은 사용자가 누를 때만 연다. 화면을 열 때 저절로 띄우지 않는 것은 ADR 0077 "누를 때만"과
 * 같은 원칙이다.
 */
export async function configureSidePanel(host: SidePanelHost): Promise<void> {
  await host.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
}

/** eaT 화면의 단추가 쓰는 크롬 API의 최소 모양이다. `open`은 Chrome 116부터 있어 그보다 낮은 크롬에는 없다. */
export interface PanelDoorHost {
  readonly runtime: {
    onMessage: {
      addListener(
        listener: (
          message: unknown,
          sender: { readonly tab?: { readonly windowId?: number } },
          sendResponse: (answer: boolean) => void,
        ) => boolean | undefined,
      ): void;
    };
  };
  readonly sidePanel: { open?(options: { windowId: number }): Promise<void> };
  readonly windows: { get(windowId: number): Promise<{ readonly type?: string }> };
}

/**
 * 패널은 확장 단추로 열 때와 같이 창 하나에 하나로 연다(`windowId`). 탭에 매어 열면 다른 eaT 탭으로 옮길 때 패널이 사라진다.
 *
 * 묻기에는 이 창에서 열 수 있는지 답한다. `open`이 없는 크롬과, 사이드 패널 자리가 없는 팝업 창에는 눌러도 열리지 않는 단추를 그리지 않게 한다.
 */
export function registerPanelDoor(host: PanelDoorHost): void {
  host.runtime.onMessage.addListener((message, sender, sendResponse) => {
    const type = typeof message === 'object' && message !== null ? (message as { type?: unknown }).type : undefined;
    const windowId = sender.tab?.windowId;
    const fromDoor = type === ASK_PANEL_DOOR || type === OPEN_PANEL;
    if (!fromDoor || windowId === undefined) return undefined;
    if (host.sidePanel.open === undefined) {
      sendResponse(false);
      return undefined;
    }
    // 크롬은 사용자가 누른 그 흐름 안에서만 `open`을 받는다. 그 앞에서 무엇도 기다리지 않는다.
    const answer = type === OPEN_PANEL
      ? host.sidePanel.open({ windowId }).then(() => true)
      : host.windows.get(windowId).then((window) => window.type === 'normal');
    void answer.catch(() => false).then(sendResponse);
    return true;
  });
}
