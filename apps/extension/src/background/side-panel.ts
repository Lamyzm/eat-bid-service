/** @module 책임: 확장 단추를 누르면 사이드 패널이 열리도록 크롬 sidePanel 동작을 정하는 background 칸의 설정을 소유한다. */

/** 이 함수가 쓰는 sidePanel API의 최소 모양이다. 시험에서 가짜를 넣을 수 있게 전역 대신 인자로 받는다. */
export interface SidePanelHost {
  readonly sidePanel: {
    setPanelBehavior(behavior: { openPanelOnActionClick: boolean }): Promise<void>;
  };
}

/**
 * 패널은 사용자가 확장 단추를 누를 때만 연다. 화면을 열 때 저절로 띄우지 않는 것은 ADR 0077 "누를 때만"과
 * 같은 원칙이다.
 */
export async function configureSidePanel(host: SidePanelHost): Promise<void> {
  await host.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
}
