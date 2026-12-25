import { describe, expect, test } from 'bun:test';

import type { EatTabReply, EatTabState, OpenNoticeOrder } from '../judge/open-notice';
import { createNoticeTabs, type NoticeTabsHost } from './notice-tabs';

const START = 'https://eat.example/start';
const NOTICE = '900000000001';
const OTHER = '900000000002';
const SOURCE = { windowId: 7, index: 2, incognito: false };

type Script = (order: OpenNoticeOrder, asked: number) => EatTabReply | null | 'silent';
const says = (state: EatTabState, signedIn = true): EatTabReply => ({ state, signedIn });
/** 살펴볼 때는 비어 있고, 열면 한 번 불러온 뒤 뜨는 보통 eaT 탭이다. */
const normal: Script = (order, asked) => (order.probe ? says('free') : asked < 2 ? says('opening') : says('shown'));

/** 크롬 탭 흉내다. 탭마다 답을 정한다. null은 eaT가 아닌 탭(받는 쪽 없음), `silent`는 멈춰서 답이 없는 탭이다. */
function browserWith(scripts: Record<number, Script>, extra: Record<number, { discarded?: boolean; incognito?: boolean }> = {}) {
  let clock = 0;
  const log: string[] = [];
  const asked = new Map<number, number>();
  const closed = new Set<number>();
  let created: Script = normal;
  let orders = 0;
  let nextTab = 99;
  const all = { ...scripts };
  const host: NoticeTabsHost = {
    tabs: {
      query: async () => Object.keys(all).map((id) => ({ id: Number(id), windowId: 1, incognito: false, ...extra[Number(id)] })),
      get: async (id) => (closed.has(id) ? Promise.reject(new Error('No tab')) : { id }),
      create: async (properties) => {
        log.push(`create ${JSON.stringify(properties)}`);
        const id = nextTab;
        nextTab += 1;
        all[id] = created;
        return { id, windowId: 7 };
      },
      update: async (id) => {
        if (closed.has(id)) throw new Error('No tab');
        log.push(`front ${id}`);
        return { id, windowId: 1 };
      },
      sendMessage: (id, order) => {
        const count = order.probe ? 0 : (asked.get(id) ?? 0);
        if (!order.probe) asked.set(id, count + 1);
        const answer = closed.has(id) ? null : all[id]!(order, count);
        if (answer === 'silent') return new Promise(() => undefined);
        return answer === null ? Promise.reject(new Error('Receiving end does not exist.')) : Promise.resolve(answer);
      },
    },
    windows: { update: async (id) => void log.push(`window ${id}`) },
  };
  const sleepers: { at: number; run: () => void }[] = [];
  const tabs = createNoticeTabs(host, START, {
    now: () => clock,
    sleep: (milliseconds) => new Promise((run) => sleepers.push({ at: clock + milliseconds, run })),
  }, () => `order-${(orders += 1)}`);
  /** 기다리는 일이 있으면 가장 이른 마감으로 시계를 옮겨 끝까지 돌린다. */
  const run = async <T>(work: Promise<T>): Promise<T> => {
    let settled = false;
    void work.finally(() => (settled = true)).catch(() => undefined);
    while (!settled) {
      await new Promise((resolve) => setImmediate(resolve));
      if (settled) break;
      sleepers.sort((left, right) => left.at - right.at);
      const next = sleepers.shift();
      if (next === undefined) continue;
      clock = Math.max(clock, next.at);
      next.run();
    }
    return work;
  };
  const press = (noticeId = NOTICE, incognito = false) => tabs.open(noticeId, { ...SOURCE, incognito });
  return { log, closed, press, run, open: () => run(press()), createdSays: (script: Script) => void (created = script), elapsed: () => clock, orders: () => orders };
}

describe('공고를 열 eaT 탭', () => {
  test('eaT 탭이 없으면 누른 탭 옆에 eaT 첫 화면을 열고 뜰 때까지 기다린다', async () => {
    const browser = browserWith({ 1: () => null });
    browser.createdSays((order, asked) => (asked < 3 ? null : asked < 5 ? says('not-ready', false) : normal(order, asked - 5)));
    expect(await browser.open()).toEqual({ ok: true });
    expect(browser.log).toEqual([`create {"url":"${START}","active":true,"windowId":7,"index":3}`]);
  });

  test('빈 eaT 탭이 있으면 그 탭을 앞으로 가져와 연다', async () => {
    const browser = browserWith({ 1: () => null, 2: normal });
    expect(await browser.open()).toEqual({ ok: true });
    expect(browser.log).toEqual(['front 2', 'window 1']);
  });

  test('다른 공고가 열린 탭은 앞으로 가져오지도 않고 새 탭에서 연다', async () => {
    const browser = browserWith({ 2: () => says('occupied') });
    expect(await browser.open()).toEqual({ ok: true });
    expect(browser.log).toHaveLength(1);
    expect(browser.log[0]).toStartWith('create');
  });

  test('살펴본 뒤 그 자리에 다른 공고가 열렸으면 새 탭에서 연다', async () => {
    const browser = browserWith({ 2: (order) => says(order.probe ? 'free' : 'occupied') });
    expect(await browser.open()).toEqual({ ok: true });
    expect(browser.log.map((line) => line.split(' ')[0])).toEqual(['front', 'window', 'create']);
  });

  test('같은 공고를 연달아 누르면 한 번만 열고, 여는 중인 탭을 앞으로 가져오고, 모두에게 같은 답을 준다', async () => {
    const browser = browserWith({});
    browser.createdSays((order, asked) => (asked < 3 ? null : normal(order, asked - 3)));
    const first = browser.press();
    await new Promise((resolve) => setTimeout(resolve, 5));
    const again = browser.press();
    expect(await browser.run(Promise.all([first, again]))).toEqual([{ ok: true }, { ok: true }]);
    expect(browser.log.map((line) => line.split(' {')[0])).toEqual(['create', 'front 99', 'window 1']);
    expect(browser.orders()).toBe(1);
    await browser.open();
    expect(browser.orders()).toBe(2);
  });

  test('다른 공고를 여는 중인 탭은 비어 보여도 쓰지 않는다', async () => {
    const browser = browserWith({ 2: normal });
    expect(await browser.run(Promise.all([browser.press(NOTICE), browser.press(OTHER)]))).toEqual([{ ok: true }, { ok: true }]);
    expect(browser.log.filter((line) => line.startsWith('front'))).toEqual(['front 2']);
    expect(browser.log.filter((line) => line.startsWith('create'))).toHaveLength(1);
  });

  test('시크릿 창에서 누른 같은 공고는 따로 연다', async () => {
    const browser = browserWith({});
    await browser.run(Promise.all([browser.press(NOTICE), browser.press(NOTICE, true)]));
    expect(browser.log.filter((line) => line.startsWith('create'))).toHaveLength(2);
  });

  test('여는 도중 크롬이 오류를 내도 까닭을 답한다', async () => {
    const browser = browserWith({ 2: normal });
    browser.closed.add(2);
    browser.createdSays(() => { throw new Error('tabs'); });
    expect(await browser.open()).toEqual({ ok: false, reason: 'eat-not-ready' });
  });

  test('쉬고 있는 탭, 시크릿 창의 탭, 멈춘 탭은 쓰지 않는다', async () => {
    const browser = browserWith({ 2: normal, 3: normal, 4: () => 'silent' }, { 2: { discarded: true }, 3: { incognito: true } });
    expect(await browser.open()).toEqual({ ok: true });
    expect(browser.log[0]).toStartWith('create');
  });

  test('eaT가 그 공고를 보여 주지 않으면 까닭을 돌려준다', async () => {
    const missing = browserWith({ 2: (order) => says(order.probe ? 'free' : 'opening') });
    expect(await missing.open()).toEqual({ ok: false, reason: 'not-shown' });
    const closedByUser = browserWith({ 2: (order) => says(order.probe ? 'free' : 'gone') });
    expect(await closedByUser.open()).toEqual({ ok: false, reason: 'not-shown' });
  });

  test('eaT가 준비되지 않으면 1분에 끊고, 사용자가 새 탭을 닫으면 바로 끝낸다', async () => {
    const slow = browserWith({});
    slow.createdSays(() => says('not-ready', false));
    expect(await slow.open()).toEqual({ ok: false, reason: 'eat-not-ready' });
    expect(slow.elapsed()).toBeLessThan(62_000);
    const closed = browserWith({});
    closed.closed.add(99);
    expect(await closed.open()).toEqual({ ok: false, reason: 'eat-not-ready' });
    expect(closed.elapsed()).toBeLessThan(5_000);
  });
});
