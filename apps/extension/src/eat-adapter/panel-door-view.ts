/**
 * @module 책임: eaT 공고 상세의 `eatbid 열기` 단추를 shadow DOM에 그리고, 단추에서 일어난 누름이 eaT 화면으로 번지지 않게 막는다(ADR 0155). 언제
 * 보일지는 panel-door가 정한다.
 */
import type { DrawPanelDoor, PanelDoorLook } from './panel-door';

/**
 * 오른쪽 가운데는 eaT 공고 상세의 입찰금액 칸, 추첨 번호, 동의 칸, 입찰 단추 줄이 스크롤해도 지나가지 않는 자리다(창 너비 1366·1920). 색은
 * 확장 아이콘과 패널의 `--eb-brand-strong`이 쓰는 파랑이다. eaT 글꼴과 섞이지 않게 `all: initial`로 물려받는 값을 끊는다. 투명한 테두리는 그림자를
 * 지우는 윈도우 고대비 모드에서 단추의 윤곽이 된다.
 */
const STYLE = `
:host { all: initial; }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
.door { position: fixed; z-index: 2147483000; top: 0; right: 24px; bottom: 0; height: fit-content; margin: auto 0; font-family: 'Malgun Gothic', sans-serif; letter-spacing: -0.01em; }
button { margin: 0; padding: 0; border: 0; background: none; color: inherit; font: inherit; letter-spacing: inherit; cursor: pointer; }
button:focus-visible { outline: 3px solid #191f28; outline-offset: 2px; }
.open { display: grid; justify-items: center; gap: 6px; width: 60px; padding: 9px 0 10px; border: 1px solid transparent; border-radius: 14px; background: #1b64da; color: #fff; box-shadow: 0 0 0 1px rgb(13 47 107 / 0.12), 0 4px 14px rgb(13 47 107 / 0.28); font-size: 14px; font-weight: 700; line-height: 18px; text-align: center; word-break: keep-all; }
.close { position: absolute; bottom: calc(100% + 8px); right: 0; display: grid; place-items: center; width: 28px; height: 28px; border: 1px solid transparent; border-radius: 50%; background: #fff; color: #4e5968; box-shadow: 0 0 0 1px #d1d6db, 0 1px 4px rgb(0 0 0 / 0.16); }
.notice { width: 188px; margin: 0; padding: 13px; border: 1px solid transparent; border-radius: 14px; background: #fff; color: #191f28; box-shadow: 0 0 0 1px rgb(13 47 107 / 0.1), 0 8px 28px rgb(13 47 107 / 0.24); font-size: 14px; line-height: 20px; word-break: keep-all; }
.notice:empty { width: 0; padding: 0; border: 0; box-shadow: none; }
@media (hover: hover) { .open:hover { background: #1957c2; } .close:hover { color: #191f28; } }
.open:active { background: #154b9f; }
@media print { .door { display: none; } }
`;

const SVG = 'http://www.w3.org/2000/svg';
/** eaT 화면은 문서에서 누름과 글쇠를 듣는다. 우리 단추에서 일어난 것이 거기까지 올라가지 않게 한다. */
const CONTAINED_EVENTS = ['pointerdown', 'mousedown', 'click', 'dblclick', 'keydown', 'keypress', 'keyup'] as const;
const RELEASE_EVENTS = ['pointerup', 'mouseup'] as const;

/**
 * 단추 대신 보이는 글이다. 확장을 고정하지 않은 사람에게는 주소창 옆에 eatbid 아이콘이 없어, 고정했든 안 했든 eatbid가 들어 있는 퍼즐 메뉴로 안내한다.
 * 끊긴 탭에서는 패널을 열어도 공고를 읽지 못하므로 새로고침부터 하게 한다.
 */
const NOTICES: Partial<Record<PanelDoorLook, string>> = {
  failed: '열지 못했어요. 주소창 옆 퍼즐 모양을 누르고 eatbid를 눌러 주세요',
  stale: '열지 못했어요. 새로고침한 뒤 공고를 다시 열어 주세요',
};

function icon(document: Document, size: number, box: number, shapes: readonly (readonly [string, Readonly<Record<string, string>>])[]): SVGElement {
  const root = document.createElementNS(SVG, 'svg');
  for (const [name, value] of Object.entries({ width: size, height: size, viewBox: `0 0 ${box} ${box}`, 'aria-hidden': 'true' })) root.setAttribute(name, String(value));
  for (const [tag, attributes] of shapes) {
    const shape = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attributes)) shape.setAttribute(name, value);
    root.append(shape);
  }
  return root;
}

/** 확장 아이콘(art/icon.svg)의 e를 파란 단추 위에 얹게 흰 바탕으로 뒤집은 것이다. */
const mark = (document: Document) => icon(document, 28, 96, [
  ['rect', { width: '96', height: '96', rx: '22', fill: '#fff' }],
  ['path', { d: 'M27 49 H69 A21 21 0 1 0 62.85 63.85', fill: 'none', stroke: '#1b64da', 'stroke-width': '10', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }],
]);
const cross = (document: Document) => icon(document, 12, 12, [
  ['path', { d: 'M2.5 2.5l7 7M9.5 2.5l-7 7', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round' }],
]);

export const drawPanelDoor: DrawPanelDoor = (window, actions) => {
  const { document } = window;
  const host = document.createElement('div');
  host.dataset.eatbid = 'panel-door';
  for (const type of CONTAINED_EVENTS) host.addEventListener(type, (event) => event.stopPropagation());
  // eaT에서 시작한 끌기를 단추 위에서 놓으면 eaT가 그 놓음을 들어야 끌기가 끝난다. 단추에서 시작한 누름의 놓음만 막는다.
  let pressedHere = false;
  const notePress = (event: Event) => void (pressedHere = event.composedPath().includes(host));
  window.addEventListener('pointerdown', notePress, true);
  for (const type of RELEASE_EVENTS) {
    host.addEventListener(type, (event) => {
      if (pressedHere) event.stopPropagation();
    });
  }
  // 누르는 동안에도 eaT 입력 칸의 초점을 그대로 둔다. 금액을 치다 말고 눌러도 eaT는 칸을 떠난 것으로 보지 않는다.
  host.addEventListener('mousedown', (event) => event.preventDefault());

  const root = host.attachShadow({ mode: 'open' });
  // eaT가 문서의 style 태그를 막는 정책(CSP)을 걸어도 모양이 남는 길이다.
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(STYLE);
  root.adoptedStyleSheets = [sheet];

  const pressable = (className: string, onPress: () => void, children: (Node | string)[]) => {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = className;
    node.append(...children);
    node.addEventListener('click', (event) => {
      // eaT 쪽 스크립트가 만들어 낸 누름은 사용자가 누른 것이 아니다.
      if (event.isTrusted) onPress();
    });
    return node;
  };
  const label = document.createElement('span');
  label.textContent = 'eatbid 열기';
  const open = pressable('open', actions.open, [mark(document), label]);
  const close = pressable('close', actions.dismiss, [cross(document)]);
  close.title = '지금만 숨기기';
  close.setAttribute('aria-label', close.title);
  // 읽기 프로그램은 이미 있던 자리에 들어온 글만 읽어 준다. 빈 채로 늘 두고 글만 바꾼다.
  const notice = document.createElement('p');
  notice.className = 'notice';
  notice.setAttribute('role', 'status');

  const door = document.createElement('div');
  door.className = 'door';
  door.hidden = true;
  door.append(open, notice, close);
  root.append(door);
  // eaT는 body 안을 제 것으로 다시 그린다. 그 밖에 둔다.
  document.documentElement.append(host);

  return {
    show(look) {
      const text = NOTICES[look];
      door.hidden = look === 'hidden';
      open.hidden = text !== undefined;
      notice.textContent = text ?? '';
    },
    remove() {
      window.removeEventListener('pointerdown', notePress, true);
      host.remove();
    },
  };
};
