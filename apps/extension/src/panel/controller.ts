/**
 * @module 책임: 사이드 패널이 eaT 읽기와 Server 사실을 judge가 정한 순서대로 모으고, 바뀔 때마다 다시 모아 그리며, 모은 뒤 eaT 관측을
 * 한 번 남기고, 사용자가 누른 금액 넣기·복사를 바깥에 부탁하는 panel 칸의 흐름을 소유한다. 크롬 API와 메시지는 진입점이 `PanelPorts`로 넘긴다.
 */
import type { RecordBusinessEatObservationCommand } from '@eatbid/contracts/api/v1/me';
import { systemClock } from '@eatbid/domain';
import { LOADING_GIVES_UP_AFTER, type HelpAnchor } from '@eatbid/state-words';

import { settledAttempt, type FillAttempt } from '../judge/amount-fill';
import { fillOutcomeOf } from '../judge/eat-page-messages';
import { parseEatPageReading, sameReading } from '../judge/eat-page';
import { eatObservationOrder } from '../judge/eat-observation';
import type { FillOrder } from '../judge/panel-body';
import { nextRequest, updateProgressOf, type CopyAttempt, type PanelFacts, type UpdateProgress } from '../judge/panel-facts';
import { panelView, waitsForSite } from '../judge/panel-view';
import { bidValueFact, compatibilityFact, matchBusiness, panelNoticeFact, passFact, sessionFact, type ServerResult } from '../judge/server-facts';
import { dropValueFocus, giveFocusBack } from './focus';
import type { PanelActions } from './panel-actions';
import { renderPanel } from './render';

export interface PanelPorts {
  /** 지금 창에서 보고 있는 탭의 eaT 읽기다. eaT 탭이 아니거나 답이 없으면 null이다. */
  readEatPage(): Promise<unknown>;
  /** 서버가 이 확장 버전을 아직 받는지다(#488). */
  compatibility(): Promise<ServerResult>;
  session(): Promise<ServerResult>;
  businesses(): Promise<ServerResult>;
  bidValue(businessId: string, bidNo: string): Promise<ServerResult>;
  /** 보는 공고의 지난 낙찰과 개찰 결과다(`getMyPanelNotice`). */
  panelNotice(businessId: string, bidNo: string): Promise<ServerResult>;
  /** 계정 이용권의 기간이다(`getMyReadiness`). */
  readiness(): Promise<ServerResult>;
  /** 등록 사업장의 eaT 관측을 남긴다(#272). 결과는 화면에 그리지 않는다. */
  recordEatObservation(businessId: string, observation: RecordBusinessEatObservationCommand): Promise<ServerResult>;
  /** 지금 탭의 eaT 금액 칸에 넣어 달라고 부탁한다. 답(`FillReply`)은 넣었는지만 말하고, 같게 들어갔는지는 다시 읽은 칸으로 판정한다. */
  fillEatAmount(order: FillOrder): Promise<unknown>;
  copyText(text: string): Promise<void>;
  /**
   * 웹 스토어의 새 버전을 받아 적용해 달라고 background에 부탁한다. 답은 크롬 `requestUpdateCheck`의 status다. 새 버전을 다 받으면
   * 확장이 다시 떠 패널이 닫혔다 열린다.
   */
  updateExtension(): Promise<unknown>;
  openSite(page: 'login' | 'setup' | 'account', businessNumber?: string): void;
  /** 사이트의 공고 상세(`auction`)나 넣을 공고 목록(`work`)을 사이트 탭 하나에 연다(#982). */
  openWork(target: { readonly page: 'auction'; readonly auctionId: string } | { readonly page: 'work' }): void;
  /** 사이트의 공개 도움말에서 그 표지의 글을 연다(ADR 0096 결정 3). */
  openHelp(anchor: HelpAnchor): void;
  /** 다시 모을 때다(탭 바뀜, eaT 화면 바뀜, 사이트 로그인 탭 닫힘, 패널이 다시 보임). */
  onRefresh(listener: () => void): void;
  /** 다른 창에 있다가 패널이 있는 창으로 돌아온 때다. 패널이 가려지지 않았으면 `onRefresh`의 "다시 보임"이 오지 않는다. */
  onReturn(listener: () => void): void;
  /** 같은 공고·같은 업체인 채 eaT 금액 칸만 바뀐 때다. Server에 다시 묻지 않는다. */
  onAmountChange(listener: () => void): void;
}

/**
 * 한 번 모으기는 judge의 `nextRequest`가 "없음"을 낼 때까지 한 단계씩 묻는다. 앞 단계가 막히면 뒤 요청을 보내지 않는다.
 *
 * 모으는 사이에 다시 모으기가 시작되면 앞의 결과는 버린다. 늦게 끝난 옛 요청이 새 업체·새 공고 화면을 덮으면 다른 업체의 값이 보인다.
 *
 * 마지막으로 누른 넣기와 복사는 패널이 들고 있다가 공고나 사업장이 바뀌면 지운다. 무엇으로 보일지는 judge가 그 답과 다시 읽은 칸으로 정한다.
 *
 * eaT 관측은 한 번 모으기가 끝난 뒤 보낸다. 이 패널이 이미 남긴 관측(같은 사업장·공고·판정·금액)은 다시 보내지 않는다 — Server도
 * 같은 내용은 한 줄로 모으지만, 화면이 바뀔 때마다 요청이 나가면 사장님 PC에서 eaT를 여는 만큼 쓰기가 생긴다. 못 남겼으면 다음
 * 모으기에서 다시 보낸다. 관측은 화면을 막지 않는다.
 */
/** `복사됨`을 보이는 시간이다. 그 뒤에 다른 것을 복사할 수 있어 계속 두지 않는다. 실패는 다시 누를 때까지 남긴다. */
const COPIED_SHOWN_MS = 1_400;

/** 스토어에서 새 버전을 받는 데 기다리는 마감이다. 확장 zip은 작아 보통 몇 초면 끝난다. */
const UPDATE_DEADLINE_MS = 60_000;

/** 마감까지 남은 시간을 다시 셈하는 간격이다. 화면의 가장 작은 단위가 분이다. */
const CLOCK_TICK_MS = 60_000;

/** 패널의 지금은 한국 시각이다. 만료일 표기와 마감까지 남은 시간에 쓴다. 시계는 domain의 한 곳에서만 읽는다(AGENTS 17). */
function now() {
  return systemClock.now().toZonedDateTimeISO('Asia/Seoul');
}

export function startPanel(root: Element, ports: PanelPorts): void {
  let generation = 0;
  let fillAttempt: FillAttempt | undefined;
  let copyAttempt: CopyAttempt | undefined;
  let fillPresses = 0;
  let copyPresses = 0;
  let complete: PanelFacts | null = null;
  /** 지금 그린 공고와 사업장이다. 누른 넣기·복사와 초점은 이 둘이 같은 동안만 유효하다. */
  let shownFor: { readonly bidNo: string | null; readonly firm: string | null } = { bidNo: null, firm: null };
  /** 모으는 사이에 칸이 바뀌었다는 신호가 왔다. 그 모으기는 바뀌기 전 칸을 읽었을 수 있어 끝나면 한 번 다시 읽는다. */
  let rereadAfterCollect = false;
  const recorded = new Set<string>();

  /** 마지막으로 그린 화면이다. 조용히 모은 결과가 이것과 같으면 다시 그리지 않는다. */
  let drawnView = '';
  const viewKey = (facts: PanelFacts) => JSON.stringify(panelView(facts));

  const draw = (facts: PanelFacts) => {
    drawnView = viewKey(facts);
    renderPanel(root, panelView(facts), actions);
  };

  const actions: PanelActions = {
    signIn: () => ports.openSite('login'),
    openSetup: () => ports.openSite('setup'),
    register: (businessNumber) => ports.openSite('setup', businessNumber),
    signOutOnSite: () => ports.openSite('account'),
    openAuction: (auctionId) => ports.openWork({ page: 'auction', auctionId }),
    openWork: () => ports.openWork({ page: 'work' }),
    openHelp: (anchor) => ports.openHelp(anchor),
    retry: () => void collect(),
    fill: (order) => void fill(order),
    copy: (text) => void copy(text),
    update: () => void update(),
  };

  let updateProgress: UpdateProgress | undefined;

  /** 모은 사실에 사용자가 누른 일(넣기·복사·업데이트)을 얹는다. */
  const withPresses = (facts: PanelFacts): PanelFacts => ({
    ...facts,
    ...(fillAttempt === undefined ? {} : { fillAttempt }),
    ...(copyAttempt === undefined ? {} : { copyAttempt }),
    ...(updateProgress === undefined ? {} : { update: updateProgress }),
  });

  const redrawUpdate = () => {
    if (complete === null) return;
    draw(withPresses(complete));
  };

  /**
   * 누른 즉시 받는 중으로 그리고, 스토어 답이 오면 받는 중·아직 없음·확인 못 함으로 다시 그린다. 받는 중은 새 버전을 다 받아 확장이
   * 다시 뜨면 끝난다 — 그 신호가 오지 않을 수 있어 마감을 두고, 넘기면 확인 못 함으로 돌려 다시 누를 수 있게 한다.
   */
  async function update(): Promise<void> {
    updateProgress = 'fetching';
    redrawUpdate();
    const status = await ports.updateExtension().catch(() => null);
    updateProgress = updateProgressOf(status);
    redrawUpdate();
    if (updateProgress !== 'fetching') return;
    setTimeout(() => {
      if (updateProgress !== 'fetching') return;
      updateProgress = 'failed';
      redrawUpdate();
    }, UPDATE_DEADLINE_MS);
  }

  /** `quiet`면 모으는 동안 지금 화면을 그대로 두고, 다 모은 뒤 보일 것이 달라졌을 때만 그린다. */
  async function collect({ quiet = false } = {}): Promise<void> {
    generation += 1;
    const mine = generation;
    const current = () => mine === generation;
    complete = null;
    const reading = parseEatPageReading(await ports.readEatPage().catch(() => null));
    if (!current()) return;
    const bidNo = reading?.bidNo ?? null;
    const firm = reading?.firm?.businessNumber ?? null;
    // eaT가 상세를 다시 받는 동안은 사업자번호가 잠깐 없다. 모르는 번호로는 바뀌었다고 하지 않고, 아는 번호끼리 다를 때만 버린다.
    const moved = bidNo !== shownFor.bidNo || (firm !== null && shownFor.firm !== null && firm !== shownFor.firm);
    if (moved) {
      fillAttempt = undefined;
      copyAttempt = undefined;
      dropValueFocus(root);
    }
    if (moved || shownFor.firm === null) shownFor = { bidNo, firm };
    fillAttempt = settledAttempt(reading, fillAttempt);
    let facts: PanelFacts = { reading, session: undefined, now: now() };
    if (!quiet) draw(withPresses(facts));
    // 모으기가 마감을 넘기면 지금까지 모은 사실 위에 실패를 그린다. 늦게라도 답이 오면 아래 그리기가 그 답으로 덮는다.
    const giveUp = setTimeout(() => {
      if (current() && complete === null) draw(withPresses({ ...facts, stalled: true }));
    }, LOADING_GIVES_UP_AFTER);
    // 버전 판정은 judge의 순서 밖에서 맨 먼저 한 번 묻는다. 막히면 nextRequest가 "없음"을 내 세션·값 요청이 나가지 않는다.
    facts = { ...facts, compatibility: compatibilityFact(await ports.compatibility()) };
    if (!current()) return;
    for (;;) {
      const next = nextRequest(facts);
      if (next.kind === 'none') break;
      if (next.kind === 'panel-notice' && panelView(facts).body.kind !== 'checking') {
        // 공고 기록을 기다리지 않고 값부터 보인다. 기다리는 동안 사장님이 넣기를 누르거나 칸이 바뀌어도 이어진다.
        clearTimeout(giveUp);
        await settle(facts, quiet);
        if (!current()) return;
      }
      if (next.kind === 'session') facts = { ...facts, session: sessionFact(await ports.session()) };
      else if (next.kind === 'businesses') facts = { ...facts, match: matchBusiness(await ports.businesses(), next.businessNumber) };
      else if (next.kind === 'bid-value') facts = { ...facts, value: bidValueFact(await ports.bidValue(next.businessId, next.bidNo)) };
      else if (next.kind === 'panel-notice') {
        const record = panelNoticeFact(await ports.panelNotice(next.businessId, next.bidNo));
        // 묻는 사이 금액 칸을 다시 읽었으면 그 읽기 위에 얹는다.
        facts = { ...(current() ? complete ?? facts : facts), record };
      } else facts = { ...facts, pass: passFact(await ports.readiness()) };
      if (!current()) {
        clearTimeout(giveUp);
        return;
      }
    }
    clearTimeout(giveUp);
    await settle(facts, quiet || complete !== null);
  }

  /** 모은 사실을 확정해 그리고 관측을 남긴다. 모으는 사이 칸이 바뀌었다는 신호가 있었으면 한 번 다시 읽는다. */
  async function settle(facts: PanelFacts, quiet: boolean): Promise<void> {
    complete = facts;
    if (!quiet || viewKey(withPresses(facts)) !== drawnView) draw(withPresses(facts));
    void record(facts);
    if (rereadAfterCollect && facts.reading !== null) await rereadAmount();
  }

  async function record(facts: PanelFacts): Promise<void> {
    const order = eatObservationOrder(facts);
    if (order === null || recorded.has(order.key)) return;
    recorded.add(order.key);
    const result = await ports.recordEatObservation(order.businessId, order.observation).catch(() => null);
    // 닿지 못했거나(0) Server가 아팠거나(5xx) 사이트 로그인이 풀렸으면(401) 다음에 다시 모을 때 또 보낸다. 다른 4xx는 같은 몸을
    // 다시 보내도 같은 답이라 이 패널에서는 다시 보내지 않는다.
    const status = result?.status ?? 0;
    if (status === 0 || status === 401 || status >= 500) recorded.delete(order.key);
  }

  /** 금액 칸만 다시 읽어 그린다. 공고·업체가 바뀌었으면 처음부터 다시 모은다. */
  async function rereadAmount(): Promise<void> {
    const base = complete;
    if (base === null) {
      rereadAfterCollect = true;
      return;
    }
    rereadAfterCollect = false;
    const reading = parseEatPageReading(await ports.readEatPage().catch(() => null));
    // 읽는 사이 다른 읽기가 먼저 그렸으면 그쪽이 더 오래된 칸일 수 있다. 버리지 않고 새 사실 위에서 다시 읽는다.
    if (complete !== base) {
      await rereadAmount();
      return;
    }
    if (reading === null || base.reading === null || !sameReading(base.reading, reading)) {
      await collect();
      return;
    }
    fillAttempt = settledAttempt(reading, fillAttempt);
    complete = { ...base, reading };
    draw(withPresses(complete));
  }

  async function fill(order: FillOrder): Promise<void> {
    fillPresses += 1;
    const mine = fillPresses;
    const pressedFor = shownFor;
    // 예외는 부탁이나 답이 끊긴 것이라 들어갔는지 모른다. 거절과 가르고 다시 읽은 칸으로 정한다.
    const outcome = fillOutcomeOf(await ports.fillEatAmount(order).catch(() => null));
    if (mine !== fillPresses || pressedFor !== shownFor) return;
    fillAttempt = { ...order, outcome };
    await rereadAmount();
  }

  async function copy(text: string): Promise<void> {
    copyPresses += 1;
    const mine = copyPresses;
    const show = (outcome: CopyAttempt['outcome'] | null) => {
      if (mine !== copyPresses) return;
      copyAttempt = outcome === null ? undefined : { text, outcome };
      if (complete !== null) draw(withPresses(complete));
    };
    try {
      await ports.copyText(text);
    } catch {
      show('failed');
      return;
    }
    show('done');
    setTimeout(() => show(null), COPIED_SHOWN_MS);
  }

  ports.onRefresh(() => void collect());
  ports.onReturn(() => {
    // 값이 보이는 동안 창을 오갈 때마다 다시 모으지 않는다. 돌아오며 바로 누른 로그인 단추를 새로 그리면 클릭이
    // 사라지므로 화면도 그대로 둔다.
    if (complete !== null && waitsForSite(complete)) void collect({ quiet: true });
  });
  ports.onAmountChange(() => void rereadAmount());
  setInterval(() => {
    if (complete === null) return;
    complete = { ...complete, now: now() };
    if (viewKey(withPresses(complete)) !== drawnView) draw(withPresses(complete));
  }, CLOCK_TICK_MS);
  root.ownerDocument.defaultView?.addEventListener('focus', () => giveFocusBack(root));
  void collect();
}
