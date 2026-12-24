/**
 * @module 책임: 패널 상태 하나에 맨 위 판 한 장을 고르고, 그 판의 색과 단추를 잇는다. 숫자와 글은 judge와 상태 사전이 정하고, 판마다의 꼴은 값·결과·안내
 * 카드 파일이 그린다.
 */
import { CUSTOMER_STATES, customerStateCopy } from '@eatbid/state-words';

import { lacksPass, type PanelBody } from '../judge/panel-body';
import type { UpdateProgress } from '../judge/panel-facts';
import type { PanelView } from '../judge/panel-view';
import { button, element, outIcon } from './dom';
import { caption, firmTitle, hero } from './hero';
import type { PanelActions } from './panel-actions';
import { toParticle } from './particle';
import { cancelledCard, closedCard, mineCard, resultCard } from './result-card';
import { actionLabel, noValueCopy, pastSlot, stateCard } from './state-card';
import { loadingCard, valueCard } from './value-card';

const FETCHING = '받는 중이에요';

const UPDATE_NOTE: Record<UpdateProgress, string | null> = {
  idle: null,
  fetching: null,
  'not-yet': '아직 새 버전이 없어요. 잠시 뒤 다시 눌러 주세요',
  failed: '확인하지 못했어요. 잠시 뒤 다시 눌러 주세요',
};

/**
 * 받는 중에는 단추를 끄고 글자로 진행을 보이며, 스토어에 아직 새 버전이 없거나 확인하지 못했으면 그 사실을 보조 줄로 쓰고 다시 누를 수 있게 단추를
 * 되살린다.
 */
function updateCard(document: Document, progress: UpdateProgress, act: PanelActions): HTMLElement {
  const fetching = progress === 'fetching';
  // `disabled`로 끄면 누른 사람의 초점이 사라진다. 눌리지 않는다고만 알리고 자리는 지킨다.
  const update = button(document, [fetching ? FETCHING : '새 버전 받기'], fetching ? () => undefined : act.update, 'pri', 'panel-update');
  if (fetching) update.setAttribute('aria-disabled', 'true');
  const text = UPDATE_NOTE[progress];
  const note = text === null ? null : caption(document, [text], 'panel-update-note');
  if (note !== null) {
    note.setAttribute('role', 'status');
    // 다시 그린 뒤 초점이 단추로 돌아올 때 안내 줄이 함께 읽히게 잇는다. 새로 그린 상태 줄은 스크린리더가 놓칠 수 있다.
    note.id = 'panel-update-note';
    update.setAttribute('aria-describedby', note.id);
  }
  const message = element(document, 'p', { className: 'msg', testId: 'panel-message' }, ['새 버전이 필요해요', fetching ? element(document, 'span', { className: 'sr' }, [`, ${FETCHING}`]) : null]);
  message.setAttribute('role', 'status');
  return hero(document, { tone: 'teal', title: firmTitle(document, null, 'eatbid 값'), body: [message, note], actions: [update] });
}

/**
 * eaT 공고 상세가 아닌 화면의 안내다. eaT에 로그인했으면 그 사업장 이름을 사실 줄로 둔다 — 상세를 열면 어느 사업장 값이 뜰지 미리 안다. 넣을 공고
 * 목록으로 가는 단추는 사이트에 로그인했을 때만 둔다.
 */
function openDetailCard(document: Document, view: PanelView, act: PanelActions): HTMLElement {
  const firm = view.firmName === null
    ? []
    : [element(document, 'span', {}, ['eaT에는 ', element(document, 'span', { testId: 'panel-firm' }, [view.firmName]), `${toParticle(view.firmName)} 로그인했어요`])];
  return stateCard(document, customerStateCopy('eat.open-detail'), {
    openHelp: act.openHelp,
    tone: 'grey',
    firmName: null,
    detail: firm,
    buttons: view.eatbidSignedIn ? [button(document, ['넣을 공고 목록'], act.openWork, 'pri', 'panel-open-work')] : [],
  });
}

function noValueCard(document: Document, view: PanelView, state: Extract<PanelBody, { kind: 'no-value' }>['state'], act: PanelActions): HTMLElement {
  const hidden = lacksPass(state);
  return stateCard(document, noValueCopy(state, view.today), {
    openHelp: act.openHelp,
    firmName: view.firmName,
    // 이용권이 없거나 끝난 계정은 값 자리를 흐리게 가려 보인다(12-14 결정, #1150). 넣기 단추는 값이 없으니 그리지 않는다.
    tone: hidden ? 'teal' : 'grey',
    locked: hidden,
    low: hidden ? null : pastSlot(document, view.past, view.notice?.floorRate ?? null),
    // 학교·하한율은 바로 아래 확인 줄에 있어 사실 줄로 되풀이하지 않는다. 만료일처럼 확인 줄에 없는 사실만 남긴다.
    ...(!hidden && view.notice !== null ? { detail: [] } : {}),
  });
}

/** 값을 다시 넣을 수 없는 공고(넣었거나 마감됨)의 단추다. 공고를 사이트에서 알아볼 수 없으면 두지 않는다. */
function siteButton(document: Document, view: PanelView, act: PanelActions): HTMLElement | null {
  const auctionId = view.notice?.auctionId ?? null;
  return auctionId === null ? null : button(document, ['eatbid에서 이 공고 보기'], () => act.openAuction(auctionId), 'pri', 'panel-open-auction');
}

/** `roll`은 불러오던 자리에 처음 숫자가 들어올 때다. */
export function topCard(document: Document, view: PanelView, act: PanelActions, roll: boolean): HTMLElement {
  const state = view.body;
  const base = { openHelp: act.openHelp, firmName: view.firmName };
  switch (state.kind) {
    case 'checking':
      return loadingCard(document, view, customerStateCopy('loading').title);
    case 'update-required':
      return updateCard(document, state.progress, act);
    case 'eatbid-sign-in':
      // 로그인 전에는 eatbid 계정의 어느 사업장 값인지 모른다. eaT에서 읽은 이름이어도 제목에 사업장을 두지 않는다(총괄 판단).
      return stateCard(document, customerStateCopy('eatbid.sign-in'), {
        ...base,
        tone: 'teal',
        firmName: null,
        buttons: [button(document, [actionLabel('eatbid.sign-in')], act.signIn, 'pri', 'panel-sign-in')],
      });
    case 'eatbid-setup':
      return stateCard(document, customerStateCopy('eatbid.setup'), {
        ...base,
        tone: 'teal',
        buttons: [button(document, [actionLabel('eatbid.setup'), outIcon(document)], act.openSetup, 'pri', 'panel-setup')],
      });
    case 'eat-open-detail':
      return openDetailCard(document, view, act);
    case 'eat-sign-in':
      return stateCard(document, customerStateCopy('eat.sign-in'), { ...base, tone: 'grey' });
    case 'unregistered':
      return stateCard(document, customerStateCopy('business.unregistered', { businessNumber: state.businessNumber }), {
        ...base,
        tone: 'grey',
        buttons: [button(document, [actionLabel('business.unregistered'), outIcon(document)], () => act.register(state.businessNumber), 'pri', 'panel-register')],
      });
    case 'no-value':
      return noValueCard(document, view, state.state, act);
    case 'value':
      return valueCard(document, view, state, act, roll);
    case 'mine':
      return mineCard(document, view, state, siteButton(document, view, act), roll);
    case 'closed':
      return closedCard(document, view, state, siteButton(document, view, act), roll);
    case 'result':
      return resultCard(document, view, state, siteButton(document, view, act), roll);
    case 'cancelled':
      return cancelledCard(document, view, siteButton(document, view, act));
    case 'forbidden':
      return stateCard(document, customerStateCopy('eatbid.forbidden'), {
        ...base,
        tone: 'grey',
        buttons: [button(document, [actionLabel('eatbid.forbidden'), outIcon(document)], act.signOutOnSite, 'pri', 'panel-switch-account')],
      });
    case 'unavailable': {
      const failed = customerStateCopy('block.read-failed', { subject: '값' });
      // 참조 번호 글은 사전의 `page.failed` 사실 줄을 그대로 쓴다. 같은 번호를 두 화면이 다른 말로 부르지 않게 한다.
      const reference = state.referenceId === null ? [] : customerStateCopy('page.failed', { referenceId: state.referenceId }).detail;
      return stateCard(document, { ...failed, detail: reference }, {
        ...base,
        tone: 'teal',
        alert: true,
        buttons: [button(document, [CUSTOMER_STATES['block.read-failed'].actions[0]?.label ?? ''], act.retry, 'pri', 'panel-retry')],
      });
    }
  }
}
