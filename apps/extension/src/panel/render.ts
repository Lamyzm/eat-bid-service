/**
 * @module 책임: 사이드 패널 한 장을 B안(#967) 순서로 조립한다 — 맨 위 판(eatbid 값과 넣기, 또는 상태 표지) → 공고 확인표 → 접힌 모델 목록 → 사이트로 옮겨 가는
 * 글 단추 → 바닥(로그인 계정·사이트에서 로그아웃). 무엇을 보일지는 judge의 `PanelView`가, 상태의 글은 상태 사전(`@eatbid/state-words`)이
 * 정하고, 여기서는 상태마다 맨 위 판을 고르고 자리를 잇기만 한다.
 */
import { CUSTOMER_STATES, customerStateCopy, type HelpAnchor } from '@eatbid/state-words';

import type { FillOrder, PanelBody, PanelView, UpdateProgress } from '../judge/panel-view';
import { button, element, outIcon, type Children } from './dom';
import { modelsCard } from './models-card';
import { goLink, noticeCard } from './notice-card';
import { toParticle } from './particle';
import { actionLabel, noValueCopy, stateCard } from './state-card';
import { valueCard } from './value-card';

/** 패널이 바깥에 부탁하는 일이다. 크롬 API는 진입점이 넘기고 panel 칸은 모른다. */
export interface PanelActions {
  signIn(): void;
  openSetup(): void;
  register(businessNumber: string): void;
  signOutOnSite(): void;
  retry(): void;
  /** 사용자가 금액 칸에 넣기를 눌렀다(ADR 0077 조건 1). 패널이 스스로 부르지 않는다. */
  fill(order: FillOrder): void;
  copy(text: string): void;
  /** 서버가 이 버전을 막았을 때 새 버전을 받아 달라고 한다(#488). */
  update(): void;
  /** 그 표지의 공개 도움말 글을 사이트에서 연다(ADR 0096 결정 3). */
  openHelp(anchor: HelpAnchor): void;
  /** 사이트의 그 공고 상세를 연다(#982). 공고는 우리 숫자 id로만 가리킨다. */
  openAuction(auctionId: string): void;
  /** 사이트의 넣을 공고 목록을 연다(#982). */
  openWork(): void;
}

const UPDATE_NOTE: Record<UpdateProgress, string | null> = {
  idle: null,
  fetching: null,
  'not-yet': '아직 새 버전이 없어요. 잠시 뒤 다시 눌러 주세요',
  failed: '확인하지 못했어요. 잠시 뒤 다시 눌러 주세요',
};

function updateCard(document: Document, progress: UpdateProgress, act: PanelActions): HTMLElement {
  // 받는 중에는 단추를 끄고 글자로 진행을 보이며, 스토어에 아직 새 버전이 없거나 확인하지 못했으면 그 사실을 보조 줄로 쓰고 다시 누를 수
  // 있게 단추를 되살린다.
  const fetching = progress === 'fetching';
  const update = button(document, [fetching ? '받는 중이에요' : '새 버전 받기'], act.update, 'pri full', 'panel-update');
  update.disabled = fetching;
  const text = UPDATE_NOTE[progress];
  const note = text === null ? null : element(document, 'p', { className: 'sub', testId: 'panel-update-note' }, [text]);
  if (note !== null) {
    note.setAttribute('role', 'status');
    // 다시 그린 뒤 초점이 단추로 돌아올 때 안내 줄이 함께 읽히게 잇는다. 새로 그린 상태 줄은 스크린리더가 놓칠 수 있다.
    note.id = 'panel-update-note';
    update.setAttribute('aria-describedby', note.id);
  }
  const title = element(document, 'p', { className: 'ttl', testId: 'panel-message' }, ['새 버전이 필요해요']);
  title.setAttribute('role', 'status');
  return element(document, 'section', { className: 'panel vp' }, [title, note, element(document, 'div', { className: 'acts' }, [update])]);
}

/**
 * eaT 공고 상세가 아닌 화면의 표지다. eaT에 로그인했으면 그 사업장 이름을 사실 줄로 둔다 — 상세를 열면 어느 사업장 값이 뜰지 미리 안다.
 */
function openDetailCard(document: Document, view: PanelView, act: PanelActions): HTMLElement {
  const firm = view.firmName === null
    ? []
    : [element(document, 'span', {}, ['eaT에는 ', element(document, 'span', { testId: 'panel-firm' }, [view.firmName]), `${toParticle(view.firmName)} 로그인했어요`])];
  return stateCard(document, customerStateCopy('eat.open-detail'), { openHelp: act.openHelp, detail: firm });
}

/** 맨 위 판이다. 값이 있으면 값 판, 아니면 상태 표지 한 장이다. 사업장 제목은 같은 자리에 같은 꼴로 둔다. */
function topCard(document: Document, view: PanelView, state: PanelBody, act: PanelActions): HTMLElement {
  const base = { openHelp: act.openHelp, firmName: view.firmName };
  switch (state.kind) {
    case 'checking':
      return stateCard(document, customerStateCopy('loading'), base);
    case 'update-required':
      return updateCard(document, state.progress, act);
    case 'eatbid-sign-in':
      // 로그인 전에는 eatbid 계정의 어느 사업장 값인지 모른다. eaT에서 읽은 이름이어도 제목에 사업장을 두지 않는다(총괄 판단).
      return stateCard(document, customerStateCopy('eatbid.sign-in'), {
        ...base,
        firmName: null,
        buttons: [button(document, [actionLabel('eatbid.sign-in')], act.signIn, 'pri grow', 'panel-sign-in')],
      });
    case 'eatbid-setup':
      return stateCard(document, customerStateCopy('eatbid.setup'), {
        ...base,
        buttons: [button(document, [actionLabel('eatbid.setup'), outIcon(document)], act.openSetup, 'pri grow', 'panel-setup')],
      });
    case 'eat-open-detail':
      return openDetailCard(document, view, act);
    case 'eat-sign-in':
      return stateCard(document, customerStateCopy('eat.sign-in'), base);
    case 'unregistered':
      return stateCard(document, customerStateCopy('business.unregistered', { businessNumber: state.businessNumber }), {
        ...base,
        buttons: [button(
          document,
          [actionLabel('business.unregistered'), outIcon(document)],
          () => act.register(state.businessNumber),
          'pri grow',
          'panel-register',
        )],
      });
    case 'no-value': {
      // 학교·하한율은 바로 아래 확인표에 있어 사실 줄로 되풀이하지 않는다. 만료일처럼 확인표에 없는 사실만 남긴다.
      const copy = noValueCopy(state.state, view.today);
      const repeated = state.state.code === 'value.not-yet' || state.state.code === 'value.not-offered';
      // 이용권이 없거나 끝난 계정은 값 자리를 흐리게 가려 보인다(12-14 결정, #1150). 넣기 단추는 값이 없으니 그리지 않는다.
      const locked = state.state.code === 'value.pass-waiting' || state.state.code === 'value.pass-ended';
      return stateCard(document, copy, { ...base, locked, ...(repeated && view.notice !== null ? { detail: [] } : {}) });
    }
    case 'value':
      return valueCard(document, view, state, act);
    case 'forbidden':
      return stateCard(document, customerStateCopy('eatbid.forbidden'), {
        ...base,
        buttons: [button(document, [actionLabel('eatbid.forbidden'), outIcon(document)], act.signOutOnSite, 'grow', 'panel-switch-account')],
      });
    case 'unavailable': {
      const failed = customerStateCopy('block.read-failed', { subject: '값' });
      // 참조 번호 글은 사전의 `page.failed` 사실 줄을 그대로 쓴다. 같은 번호를 두 화면이 다른 말로 부르지 않게 한다.
      const reference = state.referenceId === null ? [] : customerStateCopy('page.failed', { referenceId: state.referenceId }).detail;
      return stateCard(document, { ...failed, detail: reference }, {
        ...base,
        alert: true,
        buttons: [button(document, [CUSTOMER_STATES['block.read-failed'].actions[0]?.label ?? ''], act.retry, 'pri grow', 'panel-retry')],
      });
    }
  }
}

/**
 * 사이트로 옮겨 가는 길이다. 공고를 Server가 알아봤으면 그 공고 상세, eaT 공고 상세가 아닌 화면이면 넣을 공고 목록이다. 사이트에 로그인하지
 * 않았으면 두지 않는다 — 로그인 단추가 같은 사이트로 가는 한 길이다.
 */
function siteLink(document: Document, view: PanelView, act: PanelActions): HTMLElement | null {
  if (!view.eatbidSignedIn || view.body.kind === 'update-required') return null;
  const auctionId = view.notice?.auctionId ?? null;
  if (auctionId !== null) return goLink(document, 'eatbid에서 이 공고 보기', 'panel-open-auction', () => act.openAuction(auctionId));
  return view.body.kind === 'eat-open-detail' ? goLink(document, '넣을 공고 목록', 'panel-open-work', act.openWork) : null;
}

/** 바닥 줄이다. 로그인 계정과 사이트에서 로그아웃뿐이다(#281 지적 ⑫ 가져감, ⑬ 연습 화면·⑭ 판 번호 버림). */
function foot(document: Document, view: PanelView, act: PanelActions): HTMLElement | null {
  if (!view.eatbidSignedIn) return null;
  // 이 계정으로 값을 볼 수 없으면 표지가 같은 로그아웃을 단추로 들고 있다. 같은 말을 두 번 두지 않는다.
  const signOut = view.body.kind === 'forbidden' ? null : element(document, 'button', { className: 'lnk', testId: 'panel-sign-out' }, ['사이트에서 로그아웃']);
  if (signOut !== null) {
    signOut.type = 'button';
    signOut.addEventListener('click', act.signOutOnSite);
  }
  return element(document, 'footer', { className: 'ft' }, [
    element(document, 'span', { testId: 'panel-account' }, [view.account ?? '']),
    signOut,
  ]);
}

/** 초점이 있거나 돌려받기로 한 부품의 이름이다. 사용자가 다른 부품으로 옮겼으면 그쪽을 따른다. */
function wantedFocus(root: HTMLElement): string | undefined {
  const active = root.ownerDocument.activeElement;
  if (active === null || active === root.ownerDocument.body) return root.dataset.focusWanted;
  return root.contains(active) ? (active as HTMLElement).dataset.testid : undefined;
}

/**
 * 다시 그리며 사라진 초점을 새로 그린 같은 부품에 돌려준다. 부품이 잠깐 없는 화면(불러오는 중)이면 다시 생길 때까지 기억만 한다. 패널이
 * 초점을 갖지 않은 동안에도 기억만 한다 — 사장님이 eaT 칸에 치는 사이 패널이 다시 그려져도 초점을 가져오지 않는다.
 */
export function giveFocusBack(root: Element): void {
  const { dataset, ownerDocument } = root as HTMLElement;
  if (dataset.focusWanted === undefined || !ownerDocument.hasFocus()) return;
  const target = root.querySelector<HTMLElement>(`[data-testid="${dataset.focusWanted}"]:not(:disabled)`);
  if (target === null) return;
  delete dataset.focusWanted;
  target.focus({ preventScroll: true });
}

const VALUE_BUTTONS: ReadonlySet<string | undefined> = new Set(['panel-fill', 'panel-copy']);

/** 공고가 바뀌면 앞 공고의 넣기·복사에 있던 초점은 버린다. 돌려주면 누르지 않은 공고의 넣기가 Enter 한 번 앞에 놓인다. */
export function dropValueFocus(root: Element): void {
  const element = root as HTMLElement;
  if (!VALUE_BUTTONS.has(wantedFocus(element))) return;
  delete element.dataset.focusWanted;
  (element.ownerDocument.activeElement as HTMLElement | null)?.blur();
}

export function renderPanel(root: Element, view: PanelView, act: PanelActions): void {
  const document = root.ownerDocument;
  // 사실이 바뀔 때마다 통째로 다시 그린다. 사장님이 펼쳐 둔 모델 목록은 펼친 채로 남긴다 — 사업장이 바뀌는 사이 목록 없는 상태(불러오는
  // 중)를 지나도 잃지 않게 판이 아니라 뿌리에 적어 둔다.
  const rootElement = root as HTMLElement;
  const remember = (open: boolean) => { rootElement.dataset.modelsOpen = String(open); };
  const parts: Children = [
    topCard(document, view, view.body, act),
    view.notice === null ? null : noticeCard(document, view.notice),
    view.body.kind === 'value' && view.body.models !== null
      ? modelsCard(document, view.body.models, rootElement.dataset.modelsOpen === 'true', remember)
      : null,
    siteLink(document, view, act),
  ];
  const main = element(document, 'main', { testId: 'panel-body' }, parts);
  main.dataset.state = view.body.kind;
  const wanted = wantedFocus(rootElement);
  if (wanted === undefined) delete rootElement.dataset.focusWanted;
  else rootElement.dataset.focusWanted = wanted;
  root.replaceChildren(...[main, foot(document, view, act)].filter((node): node is HTMLElement => node !== null));
  giveFocusBack(root);
}
