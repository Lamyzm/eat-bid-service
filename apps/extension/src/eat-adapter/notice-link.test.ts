import { describe, expect, test } from 'bun:test';

import { OPEN_EAT_NOTICE } from '../judge/open-notice';
import { EAT_STATE_CHANNEL } from './eat-state-channel';
import { linkEatPageToNoticeOrders, type NoticeLinkHost } from './notice-link';

const ORIGIN = 'http://127.0.0.1:4611';
const ORDER = { noticeId: '900000000001', orderId: 'a', probe: false };

function linked() {
  const posted: unknown[] = [];
  const listeners: ((event: MessageEvent) => void)[] = [];
  const timers: (() => void)[] = [];
  const page = {
    location: { origin: ORIGIN },
    addEventListener: (_type: string, listener: (event: MessageEvent) => void) => listeners.push(listener),
    postMessage: (data: unknown) => posted.push(data),
    setTimeout: (run: () => void) => timers.push(run),
    clearTimeout: () => undefined,
  };
  let receive: Parameters<NoticeLinkHost['runtime']['onMessage']['addListener']>[0] = () => undefined;
  linkEatPageToNoticeOrders({ runtime: { onMessage: { addListener: (listener) => void (receive = listener) } } }, page as unknown as Window);
  const answers: unknown[] = [];
  return {
    posted,
    answers,
    send: (message: unknown) => receive(message, {}, (answer) => answers.push(answer)),
    reply: (id: string, reply: unknown) => {
      for (const listener of listeners) listener({ data: { channel: EAT_STATE_CHANNEL, kind: 'open-notice-result', id, reply }, source: page, origin: ORIGIN } as unknown as MessageEvent);
    },
    timeout: () => timers.splice(0).forEach((run) => run()),
  };
}

describe('공고 열기 주문 잇기', () => {
  test('background의 주문을 페이지 쪽에 건네고 그 답을 한 번 돌려준다', () => {
    const link = linked();
    expect(link.send({ type: OPEN_EAT_NOTICE, ...ORDER })).toBe(true);
    expect(link.posted).toEqual([{ channel: EAT_STATE_CHANNEL, kind: 'open-notice', id: 'open-1', order: ORDER }]);
    link.reply('open-9', { state: 'shown', signedIn: true });
    expect(link.answers).toEqual([]);
    link.reply('open-1', { state: 'opening', signedIn: true });
    link.reply('open-1', { state: 'shown', signedIn: true });
    link.timeout();
    expect(link.answers).toEqual([{ state: 'opening', signedIn: true }]);
  });

  test('페이지 쪽이 답하지 않거나 모르는 답을 하면 준비되지 않은 것으로 답한다', () => {
    const silent = linked();
    silent.send({ type: OPEN_EAT_NOTICE, ...ORDER });
    silent.timeout();
    const strange = linked();
    strange.send({ type: OPEN_EAT_NOTICE, ...ORDER });
    strange.reply('open-1', { state: 'done' });
    for (const link of [silent, strange]) expect(link.answers).toEqual([{ state: 'not-ready', signedIn: false }]);
  });

  test('다른 메시지와 꼴이 어긋난 주문은 페이지 쪽에 건네지 않는다', () => {
    const link = linked();
    for (const message of [null, { type: 'eatbid:read-eat-page' }, { type: OPEN_EAT_NOTICE, ...ORDER, noticeId: 'E261204-702470-0' }]) expect(link.send(message)).toBeUndefined();
    expect(link.posted).toEqual([]);
  });
});
