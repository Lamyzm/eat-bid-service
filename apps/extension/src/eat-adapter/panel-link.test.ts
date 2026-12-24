import { describe, expect, test } from 'bun:test';

import type { EatPageReading } from '../judge/eat-page';
import { EMPTY_EAT_PAGE_STATE, type EatPageState } from '../judge/eat-page-state';
import { EAT_AMOUNT_CHANGED, EAT_PAGE_CHANGED, FILL_EAT_AMOUNT, READ_EAT_PAGE } from '../judge/eat-page-messages';
import { EAT_STATE_CHANNEL } from './eat-state-channel';
import { linkEatPageToPanel } from './panel-link';

const ORIGIN = 'http://127.0.0.1:4611';
const BID_SCREEN: EatPageState = {
  ...EMPTY_EAT_PAGE_STATE,
  screenUrl: 'ep::tm/EPTM300M02.xfdl',
  bidNumber: 'E261204-702470-0',
  signedInFirmCode: '900016',
  signedInFirmName: '해들푸드',
  businessNumber: '9000000016',
  bidAbleYn: 'Y',
};

/** postMessage 한 창을 흉내 낸다. 보낸 메시지는 `posted`에 남고 `deliver`로 이 창에서 온 메시지를 받게 한다. */
function fakeWindow() {
  const listeners: ((event: MessageEvent) => void)[] = [];
  const posted: unknown[] = [];
  const timers: (() => void)[] = [];
  const window = {
    location: { origin: ORIGIN },
    addEventListener: (_type: 'message', listener: (event: MessageEvent) => void) => listeners.push(listener),
    removeEventListener: () => undefined,
    postMessage: (data: unknown) => posted.push(data),
    setTimeout: (run: () => void) => timers.push(run),
    clearTimeout: () => undefined,
  };
  const deliver = (data: unknown, source: unknown = window) => {
    for (const listener of listeners) listener({ data, source, origin: ORIGIN } as unknown as MessageEvent);
  };
  return { window: window as unknown as Window, posted, deliver, timeout: () => timers.splice(0).forEach((run) => run()) };
}

function fakeRuntime() {
  const sent: unknown[] = [];
  let listener: ((message: unknown, sender: unknown, respond: (answer: unknown) => void) => boolean | undefined) | undefined;
  const host = {
    runtime: {
      sendMessage: async (message: unknown) => void sent.push(message),
      onMessage: { addListener: (next: typeof listener) => void (listener = next) },
    },
  };
  const send = (message: unknown) => {
    const answers: unknown[] = [];
    const async = listener?.(message, {}, (answer) => answers.push(answer));
    return { answers, async };
  };
  const ask = () => {
    const answers: EatPageReading[] = [];
    const async = listener?.({ type: READ_EAT_PAGE }, {}, (reading) => answers.push(reading as EatPageReading));
    return { answers, async };
  };
  return { host, sent, ask, send };
}

describe('eaT 페이지 쪽 다리와 패널 잇기', () => {
  test('뜰 때 페이지 쪽에 상태를 한 번 묻는다', () => {
    const page = fakeWindow();
    linkEatPageToPanel(fakeRuntime().host, page.window);
    expect(page.posted).toEqual([{ channel: EAT_STATE_CHANNEL, kind: 'request' }]);
  });

  test('첫 상태가 오기 전 패널이 물으면 첫 상태가 온 뒤에 그 읽기로 답한다', () => {
    const page = fakeWindow();
    const runtime = fakeRuntime();
    linkEatPageToPanel(runtime.host, page.window);
    const question = runtime.ask();
    expect(question.async).toBe(true);
    expect(question.answers).toEqual([]);
    page.deliver({ channel: EAT_STATE_CHANNEL, kind: 'state', state: BID_SCREEN });
    expect(question.answers.map((reading) => reading.bidNo)).toEqual(['E261204-702470-0']);
  });

  test('페이지 쪽 답이 끝내 없으면 기다림이 끝날 때 빈 읽기로 답한다', () => {
    const page = fakeWindow();
    const runtime = fakeRuntime();
    linkEatPageToPanel(runtime.host, page.window);
    const question = runtime.ask();
    page.timeout();
    expect(question.answers).toEqual([{ screen: null, bidNo: null, firm: null, ability: null, amount: null, submission: null }]);
  });

  test('읽기가 바뀔 때만 패널에 알리고 다른 창이나 꼴이 어긋난 메시지는 버린다', () => {
    const page = fakeWindow();
    const runtime = fakeRuntime();
    linkEatPageToPanel(runtime.host, page.window);
    page.deliver({ channel: EAT_STATE_CHANNEL, kind: 'state', state: BID_SCREEN });
    page.deliver({ channel: EAT_STATE_CHANNEL, kind: 'state', state: { ...BID_SCREEN } });
    page.deliver({ channel: EAT_STATE_CHANNEL, kind: 'state', state: { ...BID_SCREEN, bidNumber: 'E261204-702471-0' } }, {});
    page.deliver({ channel: EAT_STATE_CHANNEL, kind: 'state', state: { ...BID_SCREEN, bidNumber: 7 } });
    expect(runtime.sent).toEqual([{ type: EAT_PAGE_CHANGED }]);
    expect(runtime.ask().answers.map((reading) => reading.bidNo)).toEqual(['E261204-702470-0']);
  });

  test('금액 칸 쪽만 바뀌면 다시 묻기 대신 금액 바뀜만 알린다', () => {
    const page = fakeWindow();
    const runtime = fakeRuntime();
    linkEatPageToPanel(runtime.host, page.window);
    const typed = { ...BID_SCREEN, amountField: 'editable', unitPriceShown: 'N', amountValue: '3541000', amountText: '3,541,000' };
    page.deliver({ channel: EAT_STATE_CHANNEL, kind: 'state', state: BID_SCREEN });
    page.deliver({ channel: EAT_STATE_CHANNEL, kind: 'state', state: typed });
    expect(runtime.sent).toEqual([{ type: EAT_PAGE_CHANGED }, { type: EAT_AMOUNT_CHANGED }]);
  });

  test('패널의 금액 넣기 부탁을 페이지 쪽에 건네고 그 답을 돌려준다', () => {
    const page = fakeWindow();
    const runtime = fakeRuntime();
    linkEatPageToPanel(runtime.host, page.window);
    const question = runtime.send({ type: FILL_EAT_AMOUNT, bidNo: 'E261204-702470-0', amount: '3532994' });
    expect(question.async).toBe(true);
    expect(page.posted.at(-1)).toEqual({ channel: EAT_STATE_CHANNEL, kind: 'fill', id: 'fill-1', bidNo: 'E261204-702470-0', amount: '3532994' });
    page.deliver({ channel: EAT_STATE_CHANNEL, kind: 'fill-result', id: 'fill-1', reply: { outcome: 'done' } });
    expect(question.answers).toEqual([{ outcome: 'done' }]);
  });

  test('페이지 쪽이 거절하면 거절로, 넣다가 난 오류와 오지 않는 답은 모름으로 돌려준다', () => {
    const page = fakeWindow();
    const runtime = fakeRuntime();
    linkEatPageToPanel(runtime.host, page.window);
    const order = { type: FILL_EAT_AMOUNT, bidNo: 'E261204-702470-0', amount: '3532994' };
    const refused = runtime.send(order);
    page.deliver({ channel: EAT_STATE_CHANNEL, kind: 'fill-result', id: 'fill-1', reply: { outcome: 'refused', reason: 'locked' } });
    expect(refused.answers).toMatchObject([{ outcome: 'refused' }]);
    const broken = runtime.send(order);
    page.deliver({ channel: EAT_STATE_CHANNEL, kind: 'fill-result', id: 'fill-2', reply: { outcome: 'unknown', reason: 'failed' } });
    expect(broken.answers).toMatchObject([{ outcome: 'unknown' }]);
  });

  test('넣기 답이 마감까지 오지 않으면 거절이 아니라 모름으로 돌려준다', () => {
    const page = fakeWindow();
    const runtime = fakeRuntime();
    linkEatPageToPanel(runtime.host, page.window);
    const question = runtime.send({ type: FILL_EAT_AMOUNT, bidNo: 'E261204-702470-0', amount: '3532994' });
    page.timeout();
    expect(question.answers).toEqual([{ outcome: 'unknown', reason: 'timeout' }]);
  });

  test('모양이 어긋난 넣기 부탁은 페이지 쪽에 건네지 않는다', () => {
    const page = fakeWindow();
    const runtime = fakeRuntime();
    linkEatPageToPanel(runtime.host, page.window);
    const before = page.posted.length;
    expect(runtime.send({ type: FILL_EAT_AMOUNT, bidNo: 'E261204-702470-0', amount: '3,532,994' }).async).toBeUndefined();
    expect(page.posted.length).toBe(before);
  });
});
