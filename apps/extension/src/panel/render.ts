/**
 * @module 책임: 사이드 패널 한 장을 확정 시안 순서(PDR-0047)로 조립한다 — 공고 화면은 머리, 값 판, 사업장·지난 낙찰·최근 1년 칸, 바닥 줄이고 안내 화면은
 * 안내 판, 오늘 넣을 공고, 바닥 줄이다. 사실이 바뀔 때마다 다시 그려도 바뀐 칸만 갈아 끼워 펼친 칸, 스크롤 자리, 초점, 움직이던 숫자가 이어지게 한다.
 */
import type { PanelBody } from '../judge/panel-body';
import type { PanelView } from '../judge/panel-view';
import { button, element, icon } from './dom';
import { firmsSection } from './firms-section';
import { giveFocusBack, rememberFocus } from './focus';
import { noticeHead } from './notice-head';
import type { PanelActions } from './panel-actions';
import { pastSection } from './past-section';
import { CLOSE_BUTTON, openerOf, type Expansion, type SectionId } from './section';
import { todaySection } from './today-section';
import { hasSiteButton, topCard } from './top-card';
import { yearSection } from './year-section';

/** 앞서 그린 화면에서 이어 갈 것이다. */
interface Memory {
  /**
   * 마지막으로 그린 화면과 그 단추들이 할 일이다. 바뀌지 않은 칸은 앞서 그린 단추를 그대로 쓰므로, 단추는 만들 때의 화면이 아니라 이것을 읽어 다시
   * 그린다. 만들 때의 것을 쓰면 다른 공고로 옮긴 뒤 칸을 펼쳤을 때 앞 공고의 값과 복사할 금액이 돌아온다.
   */
  drawn: { readonly view: PanelView; readonly act: PanelActions } | null;
  /** 마지막으로 그린 공고의 공고번호다. */
  notice: string | null;
  body: PanelBody['kind'] | null;
  /** 사장님이 펼친 칸이다. 불러오는 중처럼 칸을 못 펼치는 상태를 지나도 남긴다. */
  open: SectionId | null;
  /** 지금 펼친 칸을 닫는다. 펼친 칸이 없으면 null이다. */
  close: (() => void) | null;
}

const memories = new WeakMap<Element, Memory>();

function memoryOf(root: Element): Memory {
  const known = memories.get(root);
  if (known !== undefined) return known;
  const fresh: Memory = { drawn: null, notice: null, body: null, open: null, close: null };
  memories.set(root, fresh);
  root.ownerDocument.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') fresh.close?.();
  });
  return fresh;
}

/** 화면의 칸 하나다. `key`는 그 칸이 쓰는 재료 전부이며, 같으면 앞서 그린 칸을 그대로 둔다. */
interface Part {
  readonly slot: string;
  readonly key: string;
  make(): HTMLElement;
}

const keys = new WeakMap<Element, string>();

/** 바뀐 칸만 갈아 끼운다. 칸의 차례는 늘 같으므로 남은 칸은 옮기지 않는다 — 옮기면 스크롤과 초점이 사라진다. */
function place(main: HTMLElement, parts: readonly Part[]): void {
  const slots = new Set(parts.map((part) => part.slot));
  for (const child of [...main.children]) if (!slots.has((child as HTMLElement).dataset.slot ?? '')) child.remove();
  let next = main.firstElementChild;
  for (const { slot, key, make } of parts) {
    const old = next !== null && (next as HTMLElement).dataset.slot === slot ? next : null;
    if (old !== null && keys.get(old) === key) {
      next = old.nextElementSibling;
      continue;
    }
    const fresh = make();
    fresh.dataset.slot = slot;
    keys.set(fresh, key);
    if (old === null) main.insertBefore(fresh, next);
    else {
      next = old.nextElementSibling;
      old.replaceWith(fresh);
    }
  }
}

/** 바닥 줄이다. 왼쪽은 사이트에서 이 공고를 보는 길이나 로그인 계정, 오른쪽은 사이트 로그아웃이다. */
function foot(document: Document, view: PanelView, act: PanelActions): HTMLElement {
  const auctionId = view.notice?.auctionId ?? null;
  const left = !view.eatbidSignedIn ? element(document, 'span')
    : auctionId !== null && !hasSiteButton(view) ? button(document, ['eatbid에서 이 공고 보기', icon(document, 'out', 14)], () => act.openAuction(auctionId), '', 'panel-open-auction')
      : element(document, 'span', { testId: 'panel-account' }, [view.account ?? '']);
  // 이 계정으로 값을 볼 수 없으면 판이 같은 로그아웃을 단추로 들고 있다. 같은 말을 두 번 두지 않는다.
  const signOut = !view.eatbidSignedIn || view.body.kind === 'forbidden' ? null : button(document, ['로그아웃'], act.signOutOnSite, 'out', 'panel-sign-out');
  // eaT 로그아웃으로 읽히지 않게 읽는 이름에 어디인지 붙인다.
  signOut?.setAttribute('aria-label', '사이트에서 로그아웃');
  return element(document, 'footer', { className: 'ft' }, [left, signOut]);
}

/** 펼칠 것이 있는 칸이다. 펼친 칸이 이번 화면에 없거나 아직 불러오는 중이면 접힌 화면을 그린다. */
function expandable(view: PanelView, id: SectionId): boolean {
  switch (id) {
    case 'firms': return view.firms?.state === 'known';
    case 'past': return view.past?.state === 'rows';
    case 'year': return view.year?.state === 'known';
  }
}

function sections(document: Document, view: PanelView, open: SectionId | null, expansionOf: (id: SectionId) => Expansion): readonly Part[] {
  const { firms, past, year, notice, firmName } = view;
  // 넣은 사업장 칸이 없으면 그만큼 최근 1년을 크게 쓴다. 개찰 결과 판은 선 하나만큼 높아 그 자리가 남지 않는다.
  const alone = firms === null && view.body.kind !== 'result';
  const floorText = notice?.floor ?? null;
  const all: readonly (Part & { readonly id: SectionId })[] = [
    ...(firms === null ? [] : [{ id: 'firms' as const, slot: 'firms', key: JSON.stringify([firms, open]), make: () => firmsSection(document, firms, expansionOf('firms')) }]),
    ...(past === null ? [] : [{ id: 'past' as const, slot: 'past', key: JSON.stringify([past, floorText, open]), make: () => pastSection(document, past, floorText, expansionOf('past')) }]),
    ...(year === null ? [] : [{ id: 'year' as const, slot: 'year', key: JSON.stringify([year, firmName, alone, open]), make: () => yearSection(document, year, firmName, alone, expansionOf('year')) }]),
  ];
  return open === null ? all : all.filter((part) => part.id === open);
}

export function renderPanel(root: Element, view: PanelView, act: PanelActions): void {
  const document = root.ownerDocument;
  const memory = memoryOf(root);
  memory.drawn = { view, act };
  const open = memory.open !== null && expandable(view, memory.open) ? memory.open : null;

  const toggle = (id: SectionId): void => {
    if (memory.drawn === null) return;
    const opening = memory.open !== id;
    memory.open = opening ? id : null;
    renderPanel(root, memory.drawn.view, memory.drawn.act);
    root.querySelector<HTMLElement>(`[data-testid="${opening ? CLOSE_BUTTON : openerOf(id)}"]`)?.focus({ preventScroll: true });
  };
  memory.close = open === null ? null : () => toggle(open);

  rememberFocus(root);
  const { body, firmName, notice, today, eatbidSignedIn, todayNotices, account } = view;
  const roll = memory.body === 'checking';
  const drawn = root.querySelector('main');
  const main = drawn ?? element(document, 'main', { testId: 'panel-body' });
  place(main, [
    ...(notice === null ? [] : [{ slot: 'head', key: JSON.stringify(notice), make: () => noticeHead(document, notice) }]),
    { slot: 'hero', key: JSON.stringify([body, firmName, today, eatbidSignedIn, notice?.auctionId, notice === null]), make: () => topCard(document, view, act, roll) },
    ...sections(document, view, open, (id) => ({ open: open === id, onToggle: () => toggle(id) })),
    ...(todayNotices === null ? [] : [{ slot: 'today', key: JSON.stringify(todayNotices), make: () => todaySection(document, todayNotices, act) }]),
    { slot: 'foot', key: JSON.stringify([eatbidSignedIn, account, notice?.auctionId, hasSiteButton(view), body.kind === 'forbidden']), make: () => foot(document, view, act) },
  ]);
  main.dataset.state = body.kind;
  if (drawn === null) root.replaceChildren(main);
  // 다른 공고로 옮겼으면 맨 위 판부터 보인다. 낮은 창에서는 아래로 내려가 있을 수 있다.
  const shown = notice?.bidNo ?? null;
  if (shown !== memory.notice) (document.scrollingElement ?? document.documentElement).scrollTop = 0;
  Object.assign(memory, { notice: shown, body: body.kind });
  giveFocusBack(root);
}
