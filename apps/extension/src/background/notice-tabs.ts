/**
 * @module 책임: 공고 하나를 어느 eaT 탭에서 열지 정하고, 그 탭을 앞으로 가져와 화면에 뜰 때까지 지켜보는 background 칸의 일을 소유한다
 * (ADR 0143). 여러 번 눌러도 한 번만 열게 하는 것도 여기서 한다. 탭 안에서 여는 일은 eaT 탭의 content script가, 규칙은
 * judge/open-notice가 맡는다.
 *
 * 확장에는 eaT host 권한도 `tabs` 권한도 없어 탭의 주소를 볼 수 없다. 그래서 모든 탭에 주문을 보내 보고 답하는 탭을 eaT 탭으로 본다. 우리
 * content script는 eaT에만 붙어 있어 다른 탭은 답하지 않는다.
 */
import type { OpenNoticeReply } from '@eatbid/contracts/site-extension';

import { eatTabReplyOf, OPEN_EAT_NOTICE, pickEatTab, type EatTabCandidate, type EatTabReply, type OpenNoticeOrder } from '../judge/open-notice';

interface BrowserTab {
  readonly id?: number | undefined;
  readonly windowId?: number | undefined;
  readonly index?: number | undefined;
  readonly incognito?: boolean | undefined;
  readonly discarded?: boolean | undefined;
}

/** 이 모듈이 쓰는 크롬 API의 최소 모양이다. 모두 권한 없이 부를 수 있다. 시험에서 가짜를 넣을 수 있게 전역 대신 인자로 받는다. */
export interface NoticeTabsHost {
  readonly tabs: {
    query(filter: Record<string, never>): Promise<readonly BrowserTab[]>;
    get(tabId: number): Promise<BrowserTab>;
    create(properties: { url: string; active: true; windowId?: number; index?: number }): Promise<BrowserTab>;
    update(tabId: number, properties: { active: true }): Promise<BrowserTab | undefined>;
    sendMessage(tabId: number, message: OpenNoticeOrder & { readonly type: typeof OPEN_EAT_NOTICE }): Promise<unknown>;
  };
  readonly windows: { update(windowId: number, properties: { focused: true }): Promise<unknown> };
}

export interface NoticeTabsClock {
  now(): number;
  sleep(milliseconds: number): Promise<void>;
}

/** 멈춘 탭 하나가 고르기를 잡아 두지 않게 하는 마감이다. content script는 페이지 답을 0.8초까지 기다린다. */
const REPLY_WAIT_MS = 1_200;
/** 열렸는지 다시 묻는 간격이다. 탭에 말을 거는 동안에는 크롬이 service worker를 재우지 않는다. */
const ASK_EVERY_MS = 400;
/** 이미 떠 있는 탭과 새 탭이 준비되기를 기다리는 마감이다. 새 탭은 eaT 첫 화면을 처음부터 불러온다. */
const READY_WAIT_MS = { existing: 10_000, created: 60_000 } as const;
/** 연 뒤 eaT가 공고 내용을 불러오기를 기다리는 마감이다. 없는 공고면 끝까지 내용이 없다. */
const SHOWN_WAIT_MS = 15_000;

export interface NoticeOpenSource {
  /** 사용자가 누른 사이트 탭이다. 새 탭을 그 옆에 둔다. */
  readonly windowId?: number | undefined;
  readonly index?: number | undefined;
  readonly incognito: boolean;
}

/** 공고 하나를 여는 일이다. `tabId`는 그 공고를 여는 eaT 탭이고, 탭을 고르는 중이면 null이다. */
interface OpeningJob {
  tabId: number | null;
}

export function createNoticeTabs(host: NoticeTabsHost, eatStartUrl: string, clock: NoticeTabsClock, newOrderId: () => string) {
  const opening = new Map<string, { readonly job: OpeningJob; readonly reply: Promise<OpenNoticeReply> }>();

  const bringToFront = async (tabId: number): Promise<void> => {
    const tab = await host.tabs.update(tabId, { active: true });
    if (tab?.windowId !== undefined) await host.windows.update(tab.windowId, { focused: true });
  };

  const ask = async (tabId: number, order: OpenNoticeOrder): Promise<EatTabReply | null> => {
    const answer = host.tabs.sendMessage(tabId, { type: OPEN_EAT_NOTICE, ...order }).then(eatTabReplyOf, () => null);
    return Promise.race([answer, clock.sleep(REPLY_WAIT_MS).then(() => null)]);
  };

  /** 지금 있는 eaT 탭에서 쓸 것을 골라 그 자리에서 맡아 둔다. 다른 공고를 여는 중인 탭은 고르지 않는다. */
  const takeExistingTab = async (job: OpeningJob, order: OpenNoticeOrder, incognito: boolean): Promise<void> => {
    const tabs = (await host.tabs.query({})).filter((tab) => tab.id !== undefined && tab.discarded !== true && (tab.incognito ?? false) === incognito);
    const candidates = await Promise.all(tabs.map(async (tab): Promise<EatTabCandidate | null> => {
      const reply = await ask(tab.id!, { ...order, probe: true });
      return reply === null ? null : { tabId: tab.id!, reply };
    }));
    const busy = new Set([...opening.values()].map((other) => other.job.tabId));
    job.tabId = pickEatTab(candidates.filter((candidate) => candidate !== null).filter((candidate) => !busy.has(candidate.tabId)));
  };

  /** 주문을 되풀이해 보내며 그 공고가 뜨는지 본다. `occupied`면 그 탭은 쓸 수 없으니 부르는 쪽이 새 탭을 연다. */
  const follow = async (tabId: number, order: OpenNoticeOrder, readyWait: number): Promise<OpenNoticeReply | 'occupied'> => {
    const readyBy = clock.now() + readyWait;
    let shownBy: number | null = null;
    for (;;) {
      const reply = await ask(tabId, order);
      if (reply?.state === 'shown') return { ok: true };
      if (reply?.state === 'occupied') return 'occupied';
      if (reply?.state === 'gone') return { ok: false, reason: 'not-shown' };
      if (reply?.state === 'opening') shownBy ??= clock.now() + SHOWN_WAIT_MS;
      if (shownBy !== null && clock.now() >= shownBy) return { ok: false, reason: 'not-shown' };
      if (shownBy === null && clock.now() >= readyBy) return { ok: false, reason: 'eat-not-ready' };
      // 사용자가 그 탭을 닫았으면 마감까지 기다리지 않는다.
      if (reply === null && !(await host.tabs.get(tabId).then(() => true, () => false))) return { ok: false, reason: 'eat-not-ready' };
      await clock.sleep(ASK_EVERY_MS);
    }
  };

  const start = async (job: OpeningJob, order: OpenNoticeOrder, source: NoticeOpenSource): Promise<OpenNoticeReply> => {
    await takeExistingTab(job, order, source.incognito);
    if (job.tabId !== null) {
      // 여는 동안 사용자가 진행을 보게 먼저 앞으로 가져온다.
      await bringToFront(job.tabId);
      const result = await follow(job.tabId, order, READY_WAIT_MS.existing);
      if (result !== 'occupied') return result;
      job.tabId = null;
    }
    const created = await host.tabs.create({
      url: eatStartUrl,
      active: true,
      ...(source.windowId === undefined ? {} : { windowId: source.windowId }),
      ...(source.index === undefined ? {} : { index: source.index + 1 }),
    });
    if (created.id === undefined) return { ok: false, reason: 'eat-not-ready' };
    job.tabId = created.id;
    const result = await follow(created.id, order, READY_WAIT_MS.created);
    return result === 'occupied' ? { ok: false, reason: 'not-shown' } : result;
  };

  return {
    /** 같은 공고를 여는 중이면 새로 열지 않고, 여는 중인 탭을 앞으로 가져온 뒤 같은 답을 준다. */
    async open(noticeId: string, source: NoticeOpenSource): Promise<OpenNoticeReply> {
      // 시크릿 창과 보통 창은 eaT 로그인이 따로라 한 일로 합치지 않는다.
      const key = `${source.incognito}:${noticeId}`;
      const current = opening.get(key);
      if (current !== undefined) {
        // 그 탭을 막 닫았으면 앞으로 가져올 것이 없다. 답은 여는 일이 정한다.
        if (current.job.tabId !== null) await bringToFront(current.job.tabId).catch(() => undefined);
        return current.reply;
      }
      const job: OpeningJob = { tabId: null };
      const reply = start(job, { noticeId, orderId: newOrderId(), probe: false }, source)
        .catch((): OpenNoticeReply => ({ ok: false, reason: 'eat-not-ready' }))
        .finally(() => opening.delete(key));
      opening.set(key, { job, reply });
      return reply;
    },
  };
}

export type NoticeTabs = ReturnType<typeof createNoticeTabs>;
