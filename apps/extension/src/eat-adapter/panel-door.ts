/**
 * @module 책임: eaT 공고 상세의 `eatbid 열기` 단추를 언제 보이고 숨길지 정하고, 누름을 background에 건네는 연결을 소유한다(ADR 0155). 그리기는
 * panel-door-view가 맡는다.
 */
import { ASK_PANEL_DOOR, OPEN_PANEL, PANEL_PRESENCE } from '../judge/eat-page-messages';
import { parseEatPageState, screenOf } from '../judge/eat-page-state';
import { channelMessage, EAT_STATE_CHANNEL, type EatStateRequest } from './eat-state-channel';

interface PresencePort {
  readonly name: string;
  readonly onDisconnect: { addListener(listener: () => void): void };
}

/** 이 모듈이 쓰는 크롬 runtime의 최소 모양이다. 시험에서 가짜를 넣을 수 있게 전역 대신 인자로 받는다. */
export interface PanelDoorPageHost {
  readonly runtime: {
    /** 확장이 갱신되거나 꺼지면 이미 열려 있던 탭의 content script에서는 비어 있다. */
    readonly id?: string;
    sendMessage(message: { type: typeof ASK_PANEL_DOOR | typeof OPEN_PANEL }): Promise<unknown>;
    readonly onConnect: { addListener(listener: (port: PresencePort) => void): void };
  };
}

/**
 * 단추 자리에 지금 보일 것이다. `failed`는 눌렀는데 크롬이 열지 못한 때이고, `stale`은 확장이 갱신돼 이 탭의 스크립트가 background와 끊긴 때다.
 * 끊긴 탭은 다른 길로 패널을 열어도 공고를 읽지 못해 알릴 말이 다르다.
 */
export type PanelDoorLook = 'hidden' | 'door' | 'failed' | 'stale';

/** 그려 둔 단추다. 무엇을 보일지는 모두 이 모듈이 정하고 그리는 쪽은 받은 대로 바꿔 그린다. */
export interface PanelDoorView {
  show(look: PanelDoorLook): void;
  remove(): void;
}

export type DrawPanelDoor = (window: Window, actions: { readonly open: () => void; readonly dismiss: () => void }) => PanelDoorView;

/**
 * 공고를 열거나 탭을 옮긴 뒤 이만큼 기다렸다가 단추를 보인다. 패널이 이미 열려 있으면 그사이 통로가 이어지므로, 단추가 나타났다 바로 사라지는 일이
 * 없다.
 */
const SETTLE_MS = 400;

export async function linkPanelDoor({ runtime }: PanelDoorPageHost, window: Window, draw: DrawPanelDoor): Promise<void> {
  const panels = new Set<PresencePort>();
  let onDetail = false;
  let look: PanelDoorLook = 'hidden';
  let view: PanelDoorView | undefined;
  let timer: number | undefined;

  const turn = (next: PanelDoorLook) => {
    look = next;
    view?.show(next);
  };
  const update = () => {
    window.clearTimeout(timer);
    const panelOpen = panels.size > 0;
    const inFront = window.document.visibilityState === 'visible';
    if (!onDetail || panelOpen || !inFront) {
      turn('hidden');
      return;
    }
    timer = window.setTimeout(() => {
      // 확장이 갱신되면 이 탭에 남은 옛 스크립트는 background에 말을 걸지 못한다. 눌러도 열리지 않는 단추를 새로 보이지 않는다.
      if (runtime.id === undefined) view?.remove();
      else turn('door');
    }, SETTLE_MS);
  };
  const say = async (type: typeof ASK_PANEL_DOOR | typeof OPEN_PANEL) => {
    try {
      return (await runtime.sendMessage({ type })) === true;
    } catch {
      return false;
    }
  };

  // 통로와 화면 상태는 묻기의 답보다 먼저 올 수 있어 먼저 듣는다. eaT는 페이지를 새로 불러오지 않고 목록과 상세를 바꿔 끼운다.
  window.addEventListener('message', (event) => {
    const message = channelMessage(event, window);
    const state = message?.kind === 'state' ? parseEatPageState(message.state) : null;
    if (state === null) return;
    const arrived = screenOf(state.screenUrl) !== null;
    if (arrived === onDetail) return;
    onDetail = arrived;
    update();
  });
  const request: EatStateRequest = { channel: EAT_STATE_CHANNEL, kind: 'request' };
  window.postMessage(request, window.location.origin);
  runtime.onConnect.addListener((port) => {
    if (port.name !== PANEL_PRESENCE) return;
    panels.add(port);
    update();
    port.onDisconnect.addListener(() => {
      panels.delete(port);
      update();
    });
  });
  if (!(await say(ASK_PANEL_DOOR))) return;

  const dismiss = () => {
    window.clearTimeout(timer);
    window.document.removeEventListener('visibilitychange', update);
    view?.remove();
    view = undefined;
  };
  const open = () => {
    void say(OPEN_PANEL).then((opened) => {
      // 답을 기다리는 사이 화면을 옮겨 단추가 숨었으면 늦은 답으로 글을 띄우지 않는다.
      if (!opened && look === 'door') turn(runtime.id === undefined ? 'stale' : 'failed');
    });
  };
  view = draw(window, { open, dismiss });
  window.document.addEventListener('visibilitychange', update);
  update();
}
