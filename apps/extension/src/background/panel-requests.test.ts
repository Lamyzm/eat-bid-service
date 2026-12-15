import { describe, expect, test } from 'bun:test';

import { helpPageUrl, registerPanelRequests, sitePageUrl, type PanelRequestHost } from './panel-requests';
import { createServerClient, type ServerClient, type ServerResult } from './server-client';

const EXTENSION = 'chrome-extension://abc/';
const SITE = 'https://eatbid.net';

function fakeHost() {
  type Listener = Parameters<PanelRequestHost['runtime']['onMessage']['addListener']>[0];
  let listener: Listener = () => undefined;
  const opened: string[] = [];
  const updated: string[] = [];
  const calls: string[] = [];
  const closed = new Set<number>();
  const host: PanelRequestHost = {
    runtime: { getURL: () => EXTENSION, onMessage: { addListener: (added) => (listener = added) } },
    tabs: {
      create: async ({ url }) => ({ id: opened.push(url) }),
      update: async (tabId, { url }) => {
        if (closed.has(tabId)) throw new Error('No tab with id');
        updated.push(`${tabId} ${url}`);
      },
    },
  };
  const ok: ServerResult = { status: 200, body: { ok: true } };
  const client: ServerClient = {
    compatibility: async () => (calls.push('compatibility'), ok),
    session: async () => (calls.push('session'), ok),
    businesses: async () => (calls.push('businesses'), ok),
    bidValue: async (businessId, bidNo) => (calls.push(`bid-value ${businessId} ${bidNo}`), ok),
    recordEatObservation: async (businessId, observation) => (calls.push(`eat-observation ${businessId} ${observation.bidNo}`), ok),
    readiness: async () => (calls.push('readiness'), ok),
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
  return { send, opened, updated, calls, close: (tabId: number) => closed.add(tabId) };
}

describe('패널 요청 경계', () => {
  test('확장 자신의 페이지가 보낸 요청만 Server에 넘기고 답을 돌려준다', async () => {
    const fake = fakeHost();
    expect(await fake.send({ type: 'eatbid:bid-value', businessId: '41', bidNo: 'E261204-702470-0' }, `${EXTENSION}sidepanel.html`))
      .toEqual({ kept: true, response: { status: 200, body: { ok: true } } });
    expect(fake.calls).toEqual(['bid-value 41 E261204-702470-0']);
  });

  test('eaT 관측은 계약 schema를 통과한 본문만 Server에 넘긴다', async () => {
    const fake = fakeHost();
    const from = `${EXTENSION}sidepanel.html`;
    const observation = { bidNo: 'E261202-706533-0', ability: { able: true }, submittedAmount: { amount: '3532994.00', currency: 'KRW' } };
    expect(await fake.send({ type: 'eatbid:eat-observation', businessId: '41', observation }, from))
      .toEqual({ kept: true, response: { status: 200, body: { ok: true } } });
    // 사업자번호·원문이 섞였거나 금액 꼴이 다르면 버린다.
    await fake.send({ type: 'eatbid:eat-observation', businessId: '41', observation: { ...observation, businessNumber: '9000000016' } }, from);
    await fake.send({ type: 'eatbid:eat-observation', businessId: '41', observation: { ...observation, raw: '<Dataset/>' } }, from);
    await fake.send({ type: 'eatbid:eat-observation', businessId: '41', observation: { ...observation, submittedAmount: 3532994 } }, from);
    // eaT 화면 쪽에서 온 관측은 받지 않는다.
    await fake.send({ type: 'eatbid:eat-observation', businessId: '41', observation }, 'https://ns.eat.co.kr/ep/detail');
    expect(fake.calls).toEqual(['eat-observation 41 E261202-706533-0']);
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

  test('도움말은 사이트의 공개 도움말 글 자리로 열고 글 이름 꼴이 아니면 열지 않는다', async () => {
    const fake = fakeHost();
    const from = `${EXTENSION}sidepanel.html`;
    await fake.send({ type: 'eatbid:open-help', anchor: 'value-pass-waiting' }, from);
    await fake.send({ type: 'eatbid:open-help', anchor: 'x/../../evil' }, from);
    await fake.send({ type: 'eatbid:open-help', anchor: 'value-pass-waiting' }, 'https://ns.eat.co.kr/ep/detail');
    expect(fake.opened).toEqual(['https://eatbid.net/help#value-pass-waiting']);
    expect(helpPageUrl(SITE, 'eat-open-detail')).toBe('https://eatbid.net/help#eat-open-detail');
  });

  test('이용권 기간은 패널 요청으로만 묻는다', async () => {
    const fake = fakeHost();
    await fake.send({ type: 'eatbid:readiness' }, `${EXTENSION}sidepanel.html`);
    await fake.send({ type: 'eatbid:readiness' }, 'https://ns.eat.co.kr/ep/detail');
    expect(fake.calls).toEqual(['readiness']);
  });
});

describe('Server 전송', () => {
  test('계약 경로로 사이트 쿠키를 실어 캐시 없이 묻는다', async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const client = createServerClient(SITE, async (url, init) => {
      seen.push({ url, init });
      return new Response(JSON.stringify({ state: 'auction-not-found' }), { status: 200 });
    }, '0.1.0');
    expect(await client.bidValue('41', 'E261204-702470-0')).toEqual({ status: 200, body: { state: 'auction-not-found' } });
    await client.businesses();
    await client.session();
    await client.readiness();
    expect(seen.map(({ url }) => url)).toEqual([
      'https://eatbid.net/api/v1/me/businesses/41/bid-value?bidNo=E261204-702470-0&include=business-value&include=auction-context',
      'https://eatbid.net/api/v1/me/businesses?include=supplier-label',
      'https://eatbid.net/api/v1/session',
      'https://eatbid.net/api/v1/me/readiness',
    ]);
    expect(seen[0]?.init).toMatchObject({ method: 'GET', credentials: 'include', cache: 'no-store' });
  });

  test('eaT 관측은 계약 경로로 JSON 본문을 실어 POST하고 사이트 쿠키를 싣는다', async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const client = createServerClient(SITE, async (url, init) => {
      seen.push({ url, init });
      return new Response(JSON.stringify({ state: 'recorded' }), { status: 200 });
    }, '0.1.0');
    const observation = { bidNo: 'E261202-706533-0', ability: { able: true }, submittedAmount: null } as const;
    expect(await client.recordEatObservation('41', observation)).toEqual({ status: 200, body: { state: 'recorded' } });
    expect(seen[0]?.url).toBe('https://eatbid.net/api/v1/me/businesses/41/eat-observations');
    expect(seen[0]?.init).toMatchObject({ method: 'POST', credentials: 'include', cache: 'no-store' });
    expect(JSON.parse(String(seen[0]?.init.body))).toEqual(observation);
    expect(new Headers(seen[0]?.init.headers).get('content-type')).toBe('application/json');
  });

  test('네트워크가 실패하면 상태 0, JSON이 아닌 본문이면 본문 null로 돌려준다', async () => {
    expect(await createServerClient(SITE, async () => Promise.reject(new Error('끊김')), '0.1.0').session()).toEqual({ status: 0, body: null });
    expect(await createServerClient(SITE, async () => new Response('<html>', { status: 502 }), '0.1.0').session()).toEqual({ status: 502, body: null });
  });

  test('버전 판정은 manifest 버전을 계약 경로의 query로 싣고 패널 요청으로만 나간다', async () => {
    const seen: string[] = [];
    const client = createServerClient(SITE, async (url) => {
      seen.push(url);
      return new Response(JSON.stringify({ verdict: 'supported', minimumVersion: null }), { status: 200 });
    }, '0.3.1');
    expect(await client.compatibility()).toEqual({ status: 200, body: { verdict: 'supported', minimumVersion: null } });
    expect(seen).toEqual(['https://eatbid.net/api/v1/extension/compatibility?version=0.3.1']);
    const fake = fakeHost();
    await fake.send({ type: 'eatbid:compatibility' }, `${EXTENSION}sidepanel.html`);
    await fake.send({ type: 'eatbid:compatibility' }, 'https://ns.eat.co.kr/ep/detail');
    expect(fake.calls).toEqual(['compatibility']);
  });

  test('공고 상세·넣을 공고 목록은 사이트 탭 하나를 다시 쓰고, 닫혔으면 새로 연다(#982)', async () => {
    const fake = fakeHost();
    const from = `${EXTENSION}sidepanel.html`;
    await fake.send({ type: 'eatbid:open-work', page: 'auction', auctionId: '2797346' }, from);
    await fake.send({ type: 'eatbid:open-work', page: 'work' }, from);
    await Bun.sleep(0);
    expect(fake.opened).toEqual([`${SITE}/auctions/2797346`]);
    expect(fake.updated).toEqual([`1 ${SITE}/work`]);
    fake.close(1);
    await fake.send({ type: 'eatbid:open-work', page: 'work' }, from);
    await Bun.sleep(0);
    expect(fake.opened).toEqual([`${SITE}/auctions/2797346`, `${SITE}/work`]);
    // 공고는 우리 숫자 id로만 가리킨다. 공고번호 글자나 다른 경로는 받지 않는다.
    await fake.send({ type: 'eatbid:open-work', page: 'auction', auctionId: 'E261204-702470-0' }, from);
    await fake.send({ type: 'eatbid:open-work', page: 'auction', auctionId: '../admin' }, from);
    await Bun.sleep(0);
    expect(fake.opened).toHaveLength(2);
  });
});
