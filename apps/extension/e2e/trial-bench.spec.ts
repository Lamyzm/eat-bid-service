import { expect, test, type Page } from '@playwright/test';
import { access, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

import { E2E_FAKE_EAT_ORIGIN, E2E_SITE_ORIGIN } from './ports.mjs';
import { openTrialBench } from './trial-bench.mjs';
import { isInsideWalls, launchWalledExtension, PRODUCTION_SITE_ORIGIN, resolverRules } from './walled-browser.mjs';

// 체험 계정 시험대(#1698)를 가짜 사이트·가짜 eaT로만 본다. 운영 사이트와 체험 계정에는 닿지 않는다.
const EXTENSION_DIRECTORY = process.env.EATBID_EXTENSION_DIR ?? path.resolve(import.meta.dirname, '../.output/chrome-mv3');
const REAL_EAT = 'https://ns.eat.co.kr/wat';
/** 가짜 사이트가 로그인으로 알아보는 쿠키다. */
const SESSION = 'fake-eatbid-session=1; Path=/; HttpOnly; SameSite=Lax';
const NOTICE = { firmName: '예시푸드', businessNumber: '900-00-00016', bidNo: 'E261204-702470-0', baseAmount: '3960000' };

const openBench = (requestCookies: () => Promise<readonly string[]>, renewAfterMilliseconds?: number) =>
  openTrialBench({ siteOrigin: E2E_SITE_ORIGIN, fakeEatOrigin: E2E_FAKE_EAT_ORIGIN, extensionDirectory: EXTENSION_DIRECTORY, requestCookies, renewAfterMilliseconds });

/** 이 화면이나 service worker에서 진짜 eaT를 불러 본다. 막혀서 실패해야 한다. */
const reachRealEat = (target: Pick<Page, 'evaluate'>): Promise<string> =>
  target.evaluate((url) => fetch(url, { mode: 'no-cors' }).then(() => '닿음', () => '막힘'), REAL_EAT);

/** 폴더 안 모든 파일에서 이 글자들을 찾는다. 크롬이 잡고 있어 읽을 수 없는 파일의 이름도 함께 준다. */
async function searchFiles(directory: string, words: readonly string[]): Promise<{ found: string[]; unreadable: string[] }> {
  const found: string[] = [];
  const unreadable: string[] = [];
  for (const entry of await readdir(directory, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath, entry.name);
    const bytes = await readFile(file).catch(() => null);
    if (bytes === null) unreadable.push(path.relative(directory, file));
    else if (words.some((word) => bytes.includes(word) || bytes.includes(Buffer.from(word, 'utf16le')))) found.push(path.relative(directory, file));
  }
  return { found, unreadable };
}

test.beforeEach(async ({ request }) => {
  await request.get(`${E2E_SITE_ORIGIN}/__reset`);
});

test('넘겨받은 쿠키로 로그인해 공고의 값을 읽고 가짜 eaT의 금액 칸에 넣되 입찰 단추는 누르지 않는다', async () => {
  const bench = await openBench(async () => [SESSION]);
  try {
    const notice = await bench.openNotice(NOTICE);
    expect(await notice.read()).toEqual({ state: 'value', reason: null, percent: '88.463%', won: '3,503,135원' });
    expect(await notice.fill()).toEqual({ result: 'filled', amount: '3,503,135', bidRate: '(연습 투찰률 : 88.463%)', bidButtonPresses: 0 });
    await notice.close();

    const without = await bench.openNotice({ ...NOTICE, bidNo: 'E261204-702471-0' });
    expect(await without.read()).toEqual({ state: 'no-value', reason: 'value.not-yet', percent: null, won: null });
    expect(bench.outsideRequests).toEqual([]);
  } finally {
    await bench.close();
  }
});

test('패널은 늦게 오는 아래 칸까지 채워진 뒤에 찍는다', async ({ request }, testInfo) => {
  await request.get(`${E2E_SITE_ORIGIN}/__heal?on=1`);
  const bench = await openBench(async () => [SESSION]);
  try {
    // 이 공고는 지난 낙찰과 최근 1년이 값보다 늦게 온다.
    const notice = await bench.openNotice({ ...NOTICE, bidNo: 'E261204-702498-0' });
    await notice.read();
    expect(await notice.photograph(testInfo.outputPath('panel.png'))).toBe(true);
    expect(await notice.panel.getByTestId('panel-past').innerText()).toContain('라마식품');
    expect(await notice.panel.getByTestId('panel-year-mine').count()).toBe(1);
  } finally {
    await bench.close();
  }
});

test('세션이 끝날 때가 되면 다음 공고를 열기 전에 쿠키를 새로 받는다', async () => {
  const issued: number[] = [];
  const issue = async () => [`trial-session-order=${issued.push(issued.length + 1)}; Path=/; HttpOnly; SameSite=Lax`, SESSION, 'trial-old=; Path=/; Max-Age=0'];
  const order = async (bench: Awaited<ReturnType<typeof openBench>>) =>
    (await bench.context.cookies(E2E_SITE_ORIGIN)).filter(({ name }) => name.startsWith('trial-')).map(({ name, value }) => `${name}=${value}`);

  const lasting = await openBench(issue);
  try {
    await (await lasting.openNotice(NOTICE)).close();
    expect(await order(lasting)).toEqual(['trial-session-order=1']);
  } finally {
    await lasting.close();
  }

  issued.length = 0;
  const expiring = await openBench(issue, 0);
  try {
    const notice = await expiring.openNotice(NOTICE);
    expect((await notice.read()).state).toBe('value');
    expect(await order(expiring)).toEqual(['trial-session-order=2']);
  } finally {
    await expiring.close();
  }
});

test('세션 쿠키는 크롬 프로필의 어느 파일에도 남지 않고 닫으면 프로필도 없어진다', async ({}, testInfo) => {
  const marker = `trial-marker-${crypto.randomUUID()}`;
  // 보통 프로필이면 크롬이 닫힐 때 쿠키를 적는다. 아래에서 아무것도 못 찾은 것이 찾는 방법 탓이 아님을 여기서 먼저 본다.
  const ordinaryProfile = testInfo.outputPath('ordinary-profile');
  const ordinary = await launchWalledExtension({ extensionDirectory: EXTENSION_DIRECTORY, siteOrigin: E2E_SITE_ORIGIN, profileDirectory: ordinaryProfile });
  await ordinary.context.addCookies([{ name: marker, value: '1', url: E2E_SITE_ORIGIN }]);
  await ordinary.context.close();
  expect((await searchFiles(ordinaryProfile, [marker])).found).not.toEqual([]);

  const bench = await openBench(async () => [SESSION, `${marker}=${marker}-value; Path=/; HttpOnly; SameSite=Lax`]);
  try {
    const notice = await bench.openNotice(NOTICE);
    expect((await notice.read()).state).toBe('value');
    expect((await bench.context.cookies(E2E_SITE_ORIGIN)).map(({ name }) => name)).toContain(marker);
    await bench.context.close();
    expect(await searchFiles(bench.profileDirectory, [marker])).toEqual({ found: [], unreadable: [] });
  } finally {
    await bench.close();
  }
  await expect(access(bench.profileDirectory)).rejects.toThrow();
});

test('진짜 eaT로는 eaT 화면, 패널, 사이트, service worker 어디에서도 요청이 나가지 않는다', async () => {
  const bench = await openBench(async () => [SESSION]);
  try {
    const { eat, panel } = await bench.openNotice(NOTICE);
    const site = await bench.context.newPage();
    await site.goto(`${E2E_SITE_ORIGIN}/login`);
    const worker = bench.context.serviceWorkers()[0];
    if (worker === undefined) throw new Error('service worker가 없습니다');
    for (const target of [eat, panel, site, worker]) expect(await reachRealEat(target)).toBe('막힘');
    await expect(site.goto(REAL_EAT)).rejects.toThrow(/ERR_BLOCKED_BY_CLIENT/u);
    expect(new Set(bench.outsideRequests)).toEqual(new Set([REAL_EAT]));
  } finally {
    await bench.close();
  }
});

test('이름을 푸는 규칙만으로도 진짜 eaT는 막히고 운영 사이트와 이 PC만 열린다', async () => {
  expect(resolverRules(PRODUCTION_SITE_ORIGIN)).toBe('MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE eatbid.net');
  expect(resolverRules(E2E_SITE_ORIGIN)).toBe('MAP * ~NOTFOUND, EXCLUDE 127.0.0.1');
  for (const origin of ['https://ns.eat.co.kr', 'https://eatbid.net.example.com', 'http://eatbid.net']) expect(() => resolverRules(origin)).toThrow();
  for (const url of [REAL_EAT, 'https://www.eatbid.net/', 'http://eatbid.net/', 'https://eatbid.net:8443/']) expect(isInsideWalls(url, PRODUCTION_SITE_ORIGIN)).toBe(false);
  for (const url of [`${PRODUCTION_SITE_ORIGIN}/today`, `${E2E_FAKE_EAT_ORIGIN}/eat/detail`]) expect(isInsideWalls(url, PRODUCTION_SITE_ORIGIN)).toBe(true);

  for (const siteOrigin of [E2E_SITE_ORIGIN, PRODUCTION_SITE_ORIGIN]) {
    const browser = await launchWalledExtension({ extensionDirectory: EXTENSION_DIRECTORY, siteOrigin });
    try {
      // 요청을 막는 자리를 걷어 내도 이름이 풀리지 않는다. 운영 사이트에는 들어가 보지 않는다.
      await browser.context.unrouteAll();
      const page = await browser.context.newPage();
      await expect(page.goto(REAL_EAT)).rejects.toThrow(/ERR_NAME_NOT_RESOLVED/u);
      if (siteOrigin === E2E_SITE_ORIGIN) await expect(page.goto(PRODUCTION_SITE_ORIGIN)).rejects.toThrow(/ERR_NAME_NOT_RESOLVED/u);
    } finally {
      await browser.context.close();
    }
  }
});
