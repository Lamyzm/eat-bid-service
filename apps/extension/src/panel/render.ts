/**
 * @module 책임: 사이드 패널 한 장(머리의 업체·로그인 칩 둘, 몸의 상태, 아래 설정 줄)의 DOM을 그리는 panel 칸의 화면을 소유한다.
 * 무엇을 보일지는 judge의 `PanelView`가 정하고, 여기서는 그 값을 시안대로 그리기만 한다(#270 시안 "확장 사이드 패널 · 아홉 상태").
 */
import { formatBusinessNumber } from '../judge/eat-page';
import type { AuctionHead, PanelBody, PanelView } from '../judge/panel-view';

/** 패널이 바깥에 부탁하는 일이다. 크롬 API는 진입점이 넘기고 panel 칸은 모른다. */
export interface PanelActions {
  openPractice(): void;
  signIn(): void;
  openSetup(): void;
  register(businessNumber: string): void;
  signOutOnSite(): void;
  retry(): void;
}

type Children = (Node | string | null)[];

function element<Tag extends keyof HTMLElementTagNameMap>(
  document: Document,
  tag: Tag,
  attributes: { readonly className?: string; readonly testId?: string } = {},
  children: Children = [],
): HTMLElementTagNameMap[Tag] {
  const node = document.createElement(tag);
  if (attributes.className !== undefined) node.className = attributes.className;
  if (attributes.testId !== undefined) node.dataset.testid = attributes.testId;
  node.append(...children.filter((child): child is Node | string => child !== null));
  return node;
}

function button(document: Document, label: string, onClick: () => void, className = 'primary'): HTMLButtonElement {
  const node = element(document, 'button', { className });
  node.type = 'button';
  node.textContent = label;
  node.addEventListener('click', onClick);
  return node;
}

/** 로그인 칩이다. 켜짐은 파랑, 꺼짐은 회색이고 점은 글자를 거드는 장식이다. */
function chip(document: Document, label: string, on: boolean, testId: string): HTMLElement {
  const dot = element(document, 'span', { className: 'dot' });
  dot.setAttribute('aria-hidden', 'true');
  return element(document, 'span', { className: on ? 'chip on' : 'chip', testId }, [dot, label]);
}

function header(document: Document, view: PanelView): HTMLElement {
  const brand = element(document, 'span', { className: 'brand' }, ['eat', element(document, 'span', {}, ['bid'])]);
  brand.setAttribute('aria-label', 'eatbid');
  const firm = element(document, 'h1', { className: 'firm', testId: 'panel-firm' }, [view.firmName ?? '']);
  return element(document, 'header', {}, [
    element(document, 'div', { className: 'title' }, [firm, brand]),
    element(document, 'div', { className: 'chips' }, [
      chip(document, view.eatSignedIn ? 'eaT 로그인됨' : 'eaT 로그인 안 됨', view.eatSignedIn, 'chip-eat'),
      chip(document, view.eatbidSignedIn ? 'eatbid 로그인됨' : 'eatbid 로그인 안 됨', view.eatbidSignedIn, 'chip-eatbid'),
    ]),
  ]);
}

function auctionHead(document: Document, auction: AuctionHead): HTMLElement {
  return element(document, 'div', { className: 'auction', testId: 'panel-auction' }, [
    auction.organization === null ? null : element(document, 'p', { className: 'school' }, [auction.organization]),
    element(document, 'p', { className: 'meta num', testId: 'panel-bid-number' }, [auction.bidNo]),
    auction.meta === null ? null : element(document, 'p', { className: 'meta num' }, [auction.meta]),
  ]);
}

function message(document: Document, text: string, sub: string | null = null): HTMLElement[] {
  const main = element(document, 'p', { className: 'message', testId: 'panel-message' }, [text]);
  main.setAttribute('role', 'status');
  return sub === null ? [main] : [main, element(document, 'p', { className: 'sub' }, [sub])];
}

function actionsRow(document: Document, ...buttons: HTMLButtonElement[]): HTMLElement {
  return element(document, 'div', { className: 'actions' }, buttons);
}

/** 시안의 상태마다 몸을 그린다. 번호는 시안 판의 번호다. */
function body(document: Document, state: PanelBody, actions: PanelActions): Children {
  switch (state.kind) {
    case 'checking':
      return message(document, '불러오는 중이에요');
    case 'eatbid-sign-in': // ⑥
      return [...message(document, '로그인하면 값이 나와요'), actionsRow(document, button(document, '로그인', actions.signIn))];
    case 'eatbid-setup':
      return [
        ...message(document, '사이트에서 처음 설정을 마치면 값이 나와요'),
        actionsRow(document, button(document, '사이트 열기', actions.openSetup)),
      ];
    case 'eat-sign-in': // ⑨
      return message(document, 'eaT에 로그인하면 값이 나와요');
    case 'unregistered': // ⑦
      return [
        ...message(document, '이 업체는 등록되지 않았어요', `사업자번호 ${formatBusinessNumber(state.businessNumber)}`),
        actionsRow(document, button(document, '사이트에서 등록', () => actions.register(state.businessNumber))),
      ];
    case 'no-bid-number': // ⑤
      return message(document, '공고를 열면 값이 나와요', 'eaT 입찰공고 목록에서 공고 이름을 눌러 주세요');
    case 'auction-unknown':
      return [
        element(document, 'div', { className: 'auction', testId: 'panel-auction' }, [
          element(document, 'p', { className: 'meta num', testId: 'panel-bid-number' }, [state.bidNo]),
        ]),
        ...message(document, '이 공고는 값이 없어요'),
      ];
    case 'not-enabled': // ⑧
      return [auctionHead(document, state.auction), ...message(document, '이 업체는 값이 아직 없어요')];
    case 'no-value': // ④
      return [auctionHead(document, state.auction), ...message(document, '이 공고는 값이 없어요')];
    case 'value': // ① 금액 넣기·복사 단추는 #271이 이 자리에 더한다.
      return [
        auctionHead(document, state.auction),
        element(document, 'div', { className: 'value' }, [
          element(document, 'p', { className: 'percent num', testId: 'panel-percent' }, [`${state.percent}%`]),
          element(document, 'p', { className: 'won num', testId: 'panel-won' }, [`${state.won}원`]),
        ]),
      ];
    case 'forbidden':
      return message(document, '이 계정은 아직 값을 볼 수 없어요');
    case 'unavailable':
      return [
        ...message(document, '값을 불러오지 못했어요'),
        actionsRow(document, button(document, '다시 불러오기', actions.retry, 'secondary')),
      ];
  }
}

/** 설정 줄이다. 로그인 계정, 사이트에서 로그아웃, 연습 화면, 판 번호뿐이다(#270 결정). */
function settings(document: Document, view: PanelView, version: string, actions: PanelActions): HTMLElement {
  return element(document, 'footer', {}, [
    view.account === null ? null : element(document, 'p', { className: 'account', testId: 'panel-account' }, [view.account]),
    element(document, 'div', { className: 'links' }, [
      view.eatbidSignedIn ? button(document, '사이트에서 로그아웃', actions.signOutOnSite, 'link') : null,
      button(document, '연습 화면', actions.openPractice, 'link'),
    ]),
    element(document, 'p', { className: 'version' }, [`판 ${version}`]),
  ]);
}

export function renderPanel(root: Element, view: PanelView, version: string, actions: PanelActions): void {
  const document = root.ownerDocument;
  const main = element(document, 'main', { testId: 'panel-body' }, body(document, view.body, actions));
  main.dataset.state = view.body.kind;
  root.replaceChildren(element(document, 'div', { className: 'card' }, [header(document, view), main]), settings(document, view, version, actions));
}
