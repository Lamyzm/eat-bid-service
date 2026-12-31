/**
 * @module 책임: 패널 상태 하나에 맨 위 판 한 장을 고르고, 그 판의 단추를 잇는다. 숫자와 글은 judge와 상태 사전이 정하고, 판마다의 꼴은 값·결과·안내 카드
 * 파일이 그린다.
 */
import { customerStateCopy } from '@eatbid/state-words';

import { lacksPass } from '../judge/no-value';
import type { UpdateProgress } from '../judge/panel-facts';
import type { PanelView } from '../judge/panel-view';
import { button, element, hidden } from './dom';
import { detail, messageHero } from './hero';
import type { PanelActions } from './panel-actions';
import { toParticle } from './particle';
import { cancelledCard, closedCard, mineCard, resultCard } from './result-card';
import { actionLabel, guideCard, noValueCard } from './state-card';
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
  const update = button(document, [fetching ? FETCHING : '새 버전 받기'], fetching ? () => undefined : act.update, 'go', 'panel-update');
  if (fetching) update.setAttribute('aria-disabled', 'true');
  const text = UPDATE_NOTE[progress];
  const line = text === null ? null : detail(document, [text], 'panel-update-note');
  if (line !== null) {
    line.setAttribute('role', 'status');
    // 다시 그린 뒤 초점이 단추로 돌아올 때 안내 줄이 함께 읽히게 잇는다. 새로 그린 상태 줄은 스크린리더가 놓칠 수 있다.
    line.id = 'panel-update-note';
    update.setAttribute('aria-describedby', line.id);
  }
  return messageHero(document, { title: ['새 버전이 필요해요', fetching ? hidden(document, `, ${FETCHING}`) : null], code: 'update-required', detail: [line], actions: [update] });
}

/**
 * eaT 공고 상세가 아닌 화면의 안내다. eaT에 로그인했으면 그 사업장 이름을 사실 줄로 둔다 — 상세를 열면 어느 사업장 값이 뜰지 미리 안다. 넣을 공고
 * 목록으로 가는 단추는 사이트에 로그인했을 때만 둔다.
 */
function openDetailCard(document: Document, view: PanelView, act: PanelActions): HTMLElement {
  const { firmName } = view;
  return guideCard(document, customerStateCopy('eat.open-detail'), {
    openHelp: act.openHelp,
    detail: firmName === null ? [] : [element(document, 'span', {}, ['eaT에는 ', element(document, 'span', { testId: 'panel-firm' }, [firmName]), `${toParticle(firmName)} 로그인했어요`])],
    action: view.eatbidSignedIn ? { label: '넣을 공고 목록', testId: 'panel-open-work', onPress: act.openWork } : null,
  });
}

function unavailableCard(document: Document, referenceId: string | null, act: PanelActions): HTMLElement {
  // 참조 번호 글은 사전의 `page.failed` 사실 줄을 그대로 쓴다. 같은 번호를 두 화면이 다른 말로 부르지 않게 한다.
  const reference = referenceId === null ? [] : customerStateCopy('page.failed', { referenceId }).detail;
  return guideCard(document, customerStateCopy('block.read-failed', { subject: '값' }), {
    openHelp: act.openHelp,
    detail: [...reference],
    alert: true,
    action: { label: actionLabel('block.read-failed'), testId: 'panel-retry', onPress: act.retry },
  });
}

/** 이 상태의 판이 사이트에서 이 공고를 보는 단추를 가졌는지다. 가졌으면 바닥 줄에 같은 길을 두지 않는다. */
export function hasSiteButton({ body, notice }: PanelView): boolean {
  if (notice?.auctionId == null) return false;
  switch (body.kind) {
    case 'mine': case 'closed': case 'result': case 'cancelled': return true;
    case 'no-value': return !lacksPass(body.state);
    default: return false;
  }
}

function siteButton(document: Document, view: PanelView, act: PanelActions): HTMLElement | null {
  const auctionId = view.notice?.auctionId ?? null;
  return auctionId === null || !hasSiteButton(view) ? null : button(document, ['eatbid에서 이 공고 보기'], () => act.openAuction(auctionId), 'go', 'panel-open-auction');
}

/** 공고를 연 화면이면 값이 올 자리를 지키고, 아니면 안내 판의 자리를 지킨다. */
function checkingCard(document: Document, view: PanelView): HTMLElement {
  const copy = customerStateCopy('loading');
  return view.notice === null ? messageHero(document, { title: [copy.title], code: copy.code, detail: [], actions: [] }) : loadingCard(document, view, copy.title);
}

/** `roll`은 불러오던 자리에 처음 숫자가 들어올 때다. */
export function topCard(document: Document, view: PanelView, act: PanelActions, roll: boolean): HTMLElement {
  const state = view.body;
  const { openHelp } = act;
  const site = siteButton(document, view, act);
  switch (state.kind) {
    case 'checking': return checkingCard(document, view);
    case 'update-required': return updateCard(document, state.progress, act);
    case 'eatbid-sign-in':
      return guideCard(document, customerStateCopy('eatbid.sign-in'), { openHelp, action: { label: actionLabel('eatbid.sign-in'), testId: 'panel-sign-in', onPress: act.signIn } });
    case 'eatbid-setup':
      return guideCard(document, customerStateCopy('eatbid.setup'), { openHelp, action: { label: actionLabel('eatbid.setup'), testId: 'panel-setup', onPress: act.openSetup } });
    case 'eat-open-detail': return openDetailCard(document, view, act);
    case 'eat-sign-in': return guideCard(document, customerStateCopy('eat.sign-in'), { openHelp });
    case 'unregistered':
      return guideCard(document, customerStateCopy('business.unregistered', { businessNumber: state.businessNumber }), {
        openHelp,
        action: { label: actionLabel('business.unregistered'), testId: 'panel-register', onPress: () => act.register(state.businessNumber) },
      });
    case 'no-value': return noValueCard(document, view, state.state, site, openHelp);
    case 'value': return valueCard(document, view, state, act, roll);
    case 'mine': return mineCard(document, view, state, site, act.copy, roll);
    case 'closed': return closedCard(document, view, state, site, roll);
    case 'result': return resultCard(document, view, state, site, roll);
    case 'cancelled': return cancelledCard(document, view, site);
    case 'forbidden':
      return guideCard(document, customerStateCopy('eatbid.forbidden'), { openHelp, action: { label: actionLabel('eatbid.forbidden'), testId: 'panel-switch-account', onPress: act.signOutOnSite } });
    case 'unavailable': return unavailableCard(document, state.referenceId, act);
  }
}
