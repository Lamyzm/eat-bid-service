import { describe, expect, test } from 'bun:test';

import type { OpenNoticeReply } from '@eatbid/contracts/site-extension';

import { registerSiteChannel, type SiteChannelHost } from './site-channel';

const SITE = 'https://eatbid.net';
const FROM_SITE = { url: `${SITE}/work`, frameId: 0, tab: { windowId: 7, index: 2, incognito: false } };
const OPEN = { type: 'eatbid:open-notice', externalBidId: '5700001' };

function channel() {
  let listener: Parameters<SiteChannelHost['runtime']['onMessageExternal']['addListener']>[0] = () => undefined;
  const opened: unknown[][] = [];
  const finish: ((reply: OpenNoticeReply | Error) => void)[] = [];
  const tabs = {
    open: (...args: unknown[]) => {
      opened.push(args);
      return new Promise<OpenNoticeReply>((resolve, reject) => finish.push((reply) => (reply instanceof Error ? reject(reply) : resolve(reply))));
    },
  };
  let orders = 0;
  registerSiteChannel(
    { runtime: { getManifest: () => ({ version: '0.2.0' }), onMessageExternal: { addListener: (next) => void (listener = next) } } },
    SITE,
    tabs,
    () => `order-${(orders += 1)}`,
  );
  const send = (message: unknown, sender: Parameters<typeof listener>[1] = FROM_SITE) => {
    const answers: unknown[] = [];
    const waits = listener(message, sender, (answer) => answers.push(answer));
    return { answers, waits };
  };
  return { send, opened, finish };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('사이트가 확장에 거는 말', () => {
  test('확장이 있는지 물으면 버전과 할 수 있는 일만 답한다', () => {
    expect(channel().send({ type: 'eatbid:presence' }).answers).toEqual([{ version: '0.2.0', can: ['open-notice'] }]);
  });

  test('다른 사이트, 다른 포트, 끼워 넣은 화면, 주소가 없는 곳의 말에는 답하지 않는다', () => {
    const outside = [
      { ...FROM_SITE, url: 'https://eatbid.net.example.com/' },
      { ...FROM_SITE, url: 'https://eatbid.net:8443/' },
      { ...FROM_SITE, url: 'http://eatbid.net/' },
      { ...FROM_SITE, url: 'https://ns.eat.co.kr/NeaT/eats/index.html' },
      { ...FROM_SITE, frameId: 3 },
      { frameId: 0, tab: FROM_SITE.tab },
      { url: FROM_SITE.url, frameId: 0 },
    ];
    const site = channel();
    for (const sender of outside) for (const message of [{ type: 'eatbid:presence' }, OPEN]) expect(site.send(message, sender)).toEqual({ answers: [], waits: undefined });
    expect(site.opened).toEqual([]);
  });

  test('공고 id가 어긋나거나 모르는 말이면 열지 않고 까닭을 답한다', () => {
    const site = channel();
    for (const message of [{ type: 'eatbid:open-notice' }, { ...OPEN, externalBidId: 'E261204-702470-0' }, { ...OPEN, amount: '3503135' }, { type: 'eatbid:fill-eat-amount' }, null]) {
      expect(site.send(message).answers).toEqual([{ ok: false, reason: 'bad-request' }]);
    }
    expect(site.opened).toEqual([]);
  });

  test('같은 공고를 연달아 누르면 한 번만 열고 모두에게 같은 답을 준다', async () => {
    const site = channel();
    const presses = [site.send(OPEN), site.send(OPEN), site.send(OPEN)];
    expect(presses.map(({ waits }) => waits)).toEqual([true, true, true]);
    expect(site.opened).toEqual([['5700001', 'order-1', { windowId: 7, index: 2, incognito: false }]]);
    site.finish[0]!({ ok: true });
    await settle();
    expect(presses.map(({ answers }) => answers)).toEqual([[{ ok: true }], [{ ok: true }], [{ ok: true }]]);
    site.send(OPEN);
    expect(site.opened).toHaveLength(2);
  });

  test('다른 공고와 시크릿 창에서 누른 같은 공고는 따로 연다', () => {
    const site = channel();
    site.send(OPEN);
    site.send({ ...OPEN, externalBidId: '5700002' });
    site.send(OPEN, { ...FROM_SITE, tab: { ...FROM_SITE.tab, incognito: true } });
    expect(site.opened).toHaveLength(3);
  });

  test('여는 도중 오류가 나도 답을 돌려준다', async () => {
    const site = channel();
    const press = site.send(OPEN);
    site.finish[0]!(new Error('tabs'));
    await settle();
    expect(press.answers).toEqual([{ ok: false, reason: 'eat-not-ready' }]);
  });
});
