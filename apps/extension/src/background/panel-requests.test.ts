import { describe, expect, test } from 'bun:test';

import { registerPanelRequests, sitePageUrl, type PanelRequestHost } from './panel-requests';
import { createServerClient, type ServerClient, type ServerResult } from './server-client';

const EXTENSION = 'chrome-extension://abc/';
const SITE = 'https://eatbid.net';

function fakeHost() {
  type Listener = Parameters<PanelRequestHost['runtime']['onMessage']['addListener']>[0];
  let listener: Listener = () => undefined;
  const opened: string[] = [];
  const calls: string[] = [];
  const host: PanelRequestHost = {
    runtime: { getURL: () => EXTENSION, onMessage: { addListener: (added) => (listener = added) } },
    tabs: { create: async ({ url }) => opened.push(url) },
  };
  const ok: ServerResult = { status: 200, body: { ok: true } };
  const client: ServerClient = {
    session: async () => (calls.push('session'), ok),
    businesses: async () => (calls.push('businesses'), ok),
    bidValue: async (businessId, bidNo) => (calls.push(`bid-value ${businessId} ${bidNo}`), ok),
  };
  registerPanelRequests(host, client, SITE);
  const send = (message: unknown, url: string | undefined) =>
    new Promise<{ kept: boolean | undefined; response: ServerResult | null | 'none' }>((resolve) => {
      let answer: (response: ServerResult | null) => void = () => undefined;
      const answered = new Promise<ServerResult | null>((resolveAnswer) => (answer = resolveAnswer));
      const kept = listener(message, { url }, (value) => answer(value));
      if (kept === true) void answered.then((response) => resolve({ kept, response }));
      else void Promise.race([answered, Promise.resolve('none' as const)]).then((response) => resolve({ kept, response }));
    });
  return { send, opened, calls };
}

describe('패널 요청 경계', () => {
  test('확장 자신의 페이지가 보낸 요청만 Server에 넘기고 답을 돌려준다', async () => {
    const fake = fakeHost();
    expect(await fake.send({ type: 'eatbid:bid-value', businessId: '41', bidNo: 'E261204-702470-0' }, `${EXTENSION}sidepanel.html`))
      .toEqual({ kept: true, response: { status: 200, body: { ok: true } } });
    expect(fake.calls).toEqual(['bid-value 41 E261204-702470-0']);
  });

  test('eaT 화면의 content script가 보낸 요청은 Server에 넘기지 않는다', async () => {
    const fake = fakeHost();
    await fake.send({ type: 'eatbid:session' }, 'https://ns.eat.co.kr/ep/detail');
    await fake.send({ type: 'eatbid:session' }, undefined);
    expect(fake.calls).toEqual([]);
  });

  test('모양이 어긋난 요청과 사업자번호를 실은 값 요청은 버린다', async () => {
    const fake = fakeHost();
    const from = `${EXTENSION}sidepanel.html`;
    await fake.send({ type: 'eatbid:bid-value', businessId: '41', bidNo: 'E2612' }, from);
    await fake.send({ type: 'eatbid:bid-value', businessId: '41', bidNo: 'E261204-702470-0', businessNumber: '9000000016' }, from);
    await fake.send({ type: 'eatbid:unknown' }, from);
    expect(fake.calls).toEqual([]);
  });

  test('사이트 화면은 새 탭으로 열고 등록 화면의 사업자번호는 # 뒤에만 둔다', async () => {
    const fake = fakeHost();
    await fake.send({ type: 'eatbid:open-site', page: 'setup', businessNumber: '1234567890' }, `${EXTENSION}sidepanel.html`);
    expect(fake.opened).toEqual(['https://eatbid.net/setup#business-number=1234567890']);
    expect(sitePageUrl(SITE, { type: 'eatbid:open-site', page: 'login' })).toBe('https://eatbid.net/login');
    expect(sitePageUrl(SITE, { type: 'eatbid:open-site', page: 'home' })).toBe('https://eatbid.net/');
  });
});

describe('Server 전송', () => {
  test('계약 경로로 사이트 쿠키를 실어 캐시 없이 묻는다', async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const client = createServerClient(SITE, async (url, init) => {
      seen.push({ url, init });
      return new Response(JSON.stringify({ state: 'auction-not-found' }), { status: 200 });
    });
    expect(await client.bidValue('41', 'E261204-702470-0')).toEqual({ status: 200, body: { state: 'auction-not-found' } });
    await client.businesses();
    await client.session();
    expect(seen.map(({ url }) => url)).toEqual([
      'https://eatbid.net/api/v1/me/businesses/41/bid-value?bidNo=E261204-702470-0',
      'https://eatbid.net/api/v1/me/businesses?include=supplier-label',
      'https://eatbid.net/api/v1/session',
    ]);
    expect(seen[0]?.init).toMatchObject({ method: 'GET', credentials: 'include', cache: 'no-store' });
  });

  test('네트워크가 실패하면 상태 0, JSON이 아닌 본문이면 본문 null로 돌려준다', async () => {
    expect(await createServerClient(SITE, async () => Promise.reject(new Error('끊김'))).session()).toEqual({ status: 0, body: null });
    expect(await createServerClient(SITE, async () => new Response('<html>', { status: 502 })).session()).toEqual({ status: 502, body: null });
  });
});
