/**
 * @module 책임: 사이드 패널 한 장을 확정 시안 순서(#1390)로 조립한다 — 색 판 → 확인 줄 → 색 칸 둘 → 사이트로 가는 줄 → 계정 줄. 사실이 바뀔 때마다 다시
 * 그려도 펼친 칸, 스크롤 자리, 초점, 움직이던 숫자가 이어지게 앞서 그린 화면을 기억하는 일도 여기서 맡는다.
 */
import type { PanelBody } from '../judge/panel-body';
import type { PanelView } from '../judge/panel-view';
import { element } from './dom';
import { giveFocusBack, rememberFocus } from './focus';
import { reveal, shiftTone, toneColor, unfold } from './motion';
import type { PanelActions } from './panel-actions';
import { noticeRows, siteRow, tilePair, type TileId, type Tiles } from './sheet';
import { topCard } from './top-card';

/** 앞서 그린 화면에서 이어 갈 것이다. */
interface Memory {
  bidNo: string | null;
  body: PanelBody['kind'] | null;
  /** 마지막으로 그린 판의 재료다. 같으면 판을 그대로 두어 숫자가 들어오던 움직임이 끊기지 않는다. */
  hero: string;
  /** 사장님이 펼친 칸이다. 불러오는 중처럼 칸을 못 펼치는 상태를 지나도 남긴다. */
  open: TileId | null;
  /** 펼친 칸을 바꾸는 동안 흰 면의 높이다(px). 더 짧은 칸으로 바꿔도 누른 칸이 밀리지 않는다. */
  tall: number;
  /** 펼치기 전 스크롤 자리다. 닫으면 돌아간다. */
  back: number;
}

const memories = new WeakMap<Element, Memory>();

function memoryOf(root: Element): Memory {
  const known = memories.get(root);
  if (known !== undefined) return known;
  const fresh: Memory = { bidNo: null, body: null, hero: '', open: null, tall: 0, back: 0 };
  memories.set(root, fresh);
  return fresh;
}

function tilesOf(view: PanelView): Pick<Tiles, 'models' | 'past'> {
  switch (view.body.kind) {
    case 'checking': return { models: 'waiting', past: view.past };
    case 'value': return { models: view.body.models, past: view.past };
    // 값이 없는 공고의 지난 낙찰은 맨 위 판의 흰 칸에 있다.
    case 'no-value': return { models: null, past: null };
    default: return { models: null, past: view.past };
  }
}

/** 판에 사이트 단추가 없는 공고에만 아래 줄을 둔다. 로그인 전에는 로그인 단추가 같은 사이트로 가는 한 길이다. */
function siteLine(document: Document, view: PanelView, act: PanelActions): HTMLElement | null {
  const auctionId = view.notice?.auctionId ?? null;
  const placed = view.body.kind === 'value' || view.body.kind === 'no-value';
  return placed && view.eatbidSignedIn && auctionId !== null ? siteRow(document, () => act.openAuction(auctionId)) : null;
}

/** 바닥 줄이다. 로그인 계정과 사이트에서 로그아웃뿐이다(#281 지적 ⑫ 가져감, ⑬ 연습 화면·⑭ 판 번호 버림). */
function foot(document: Document, view: PanelView, act: PanelActions): HTMLElement | null {
  if (!view.eatbidSignedIn) return null;
  // 이 계정으로 값을 볼 수 없으면 판이 같은 로그아웃을 단추로 들고 있다. 같은 말을 두 번 두지 않는다.
  const signOut = view.body.kind === 'forbidden' ? null : element(document, 'button', { className: 'txt', testId: 'panel-sign-out' }, ['사이트에서 로그아웃']);
  if (signOut !== null) {
    signOut.type = 'button';
    signOut.addEventListener('click', act.signOutOnSite);
  }
  return element(document, 'footer', { className: 'ft' }, [element(document, 'span', { testId: 'panel-account' }, [view.account ?? '']), signOut]);
}

/** 판이 쓰는 재료만 모은 열쇠다. 지난 낙찰은 값이 없는 공고의 판에만 들어간다. */
function heroKey(view: PanelView): string {
  const { body, firmName, notice, today, eatbidSignedIn } = view;
  return JSON.stringify([body, firmName, today, eatbidSignedIn, notice?.auctionId, body.kind === 'no-value' ? [view.past, notice?.floorRate] : null]);
}

export function renderPanel(root: Element, view: PanelView, act: PanelActions): void {
  const document = root.ownerDocument;
  const scroller = document.scrollingElement ?? document.documentElement;
  const memory = memoryOf(root);
  const bidNo = view.notice?.bidNo ?? null;
  const moved = bidNo !== memory.bidNo;
  if (moved) memory.tall = 0;

  const toggle = (id: TileId): void => {
    const sheet = root.querySelector<HTMLElement>('.sheet');
    const opened = root.querySelector('.ext') !== null;
    if (!opened) memory.back = scroller.scrollTop;
    memory.tall = opened ? sheet?.offsetHeight ?? 0 : 0;
    memory.open = opened && memory.open === id ? null : id;
    renderPanel(root, view, act);
    const extension = root.querySelector('.ext');
    const tile = root.querySelector('.tile.on');
    if (extension === null || tile === null) scroller.scrollTop = memory.back;
    else {
      reveal(scroller, tile, extension);
      unfold(extension);
    }
  };

  rememberFocus(root);
  const top = scroller.scrollTop;
  const key = heroKey(view);
  const drawn = root.querySelector('main');
  const main = drawn ?? element(document, 'main', { testId: 'panel-body' });
  const before = drawn === null ? null : toneColor(root);
  const kept = main.querySelector<HTMLElement>('.hero');
  if (kept === null || memory.hero !== key) {
    const card = topCard(document, view, act, memory.body === 'checking');
    if (kept === null) main.prepend(card);
    else kept.replaceWith(card);
    (root as HTMLElement).dataset.tone = card.dataset.tone;
  }

  const sheet = element(document, 'section', { className: 'sheet' }, [
    view.notice === null ? null : noticeRows(document, view.notice, view.body.kind === 'checking'),
    tilePair(document, { ...tilesOf(view), floorRate: view.notice?.floorRate ?? null, open: memory.open, onToggle: toggle }),
    siteLine(document, view, act),
    foot(document, view, act),
  ]);
  if (memory.tall > 0 && sheet.querySelector('.ext') !== null) sheet.style.minHeight = `${memory.tall}px`;
  const oldSheet = main.querySelector('.sheet');
  if (oldSheet === null) main.append(sheet);
  else oldSheet.replaceWith(sheet);
  main.dataset.state = view.body.kind;
  if (drawn === null) root.replaceChildren(main);

  Object.assign(memory, { bidNo, body: view.body.kind, hero: key });
  // 다른 공고로 옮겼으면 맨 위 판부터 보인다.
  scroller.scrollTop = moved ? 0 : top;
  if (before !== null) shiftTone(root, before);
  giveFocusBack(root);
}
