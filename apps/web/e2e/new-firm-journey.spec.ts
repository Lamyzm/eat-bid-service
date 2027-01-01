/**
 * @module 책임: 새 업체가 처음 겪는 길(로그인 → 번호 등록 → 운영자 이용권·지역·자리 → 넣을 공고 값)을 실제 Nest·실제 migration DB 위에서
 * 한 시나리오로 잇고, 화면에서 읽은 값을 확장 검증(apps/extension/e2e/journey.spec.ts)에 넘긴다(#530).
 *
 * 조각마다의 규칙(번호 형식, 이용권 기간, 지역 저장, 값 계산)은 조각 시험이 진다. 여기서는 앞 단계의 결과가 다음 화면에 실제로
 * 반영되는지만 본다 — 운영자가 바꾼 사실이 사장님 화면에, 사장님 화면의 값이 확장에 같은 값으로 닿는지. 세션은 harness가 실제
 * provider adapter로 서명해 child 환경으로만 넘긴다. Google 왕복은 여기서 증명하지 않는다.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';

import {
  meV1Operations,
  myBidBoardV1Operations,
  myBusinessBidValueV1Operations
} from '@eatbid/contracts/api/v1/me';
import {
  operatorAccountPassV1Operations,
  operatorAccountSeatV1Operations,
  operatorBusinessAreaV1Operations,
  operatorCustomerV1Operations
} from '@eatbid/contracts/api/v1/operator';

import { hydrated } from './support/hydrated';

const WEB_ORIGIN = `http://127.0.0.1:${process.env.EATBID_AUTH_E2E_WEB_PORT ?? '3147'}`;

function requiredEnvironment(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} 환경 값이 필요합니다.`);
  return value;
}

type FirmKey = 'many' | 'few' | 'none';
interface Journey {
  readonly firms: Record<FirmKey, string>;
  readonly areaCodeValueId: string;
  readonly seatItem: string;
  readonly auctions: Record<
    'floor90' | 'floor88' | 'floor90NoBase',
    { readonly bidNo: string; readonly organization: string }
  >;
  /** 세 업체가 하한 90% 공고에 받는 값이다. 한 공고의 고객 사업장은 서로 다른 값을 받는다(ADR 0156 결정 2). */
  readonly percents: Record<FirmKey, string>;
}
const journey = JSON.parse(requiredEnvironment('EATBID_E2E_JOURNEY')) as Journey;
const FIRMS: readonly FirmKey[] = ['many', 'few', 'none'];
const COOKIE_NAMES: Record<FirmKey, string> = {
  many: 'EATBID_E2E_SESSION_COOKIE_MANY',
  few: 'EATBID_E2E_SESSION_COOKIE_FEW',
  none: 'EATBID_E2E_SESSION_COOKIE_NONE'
};
const EMAILS: Record<FirmKey, string> = {
  many: 'e2e-many@example.com',
  few: 'e2e-few@example.com',
  none: 'e2e-none@example.com'
};

/** 기초금액 대비 % 한 줄이다(ADR 0074). 화면은 소수 셋째 자리에 `%`를 붙인다. */
const PERCENT = /^\d{2}\.\d{3}%$/u;
/** 값이 없는 줄의 글이다. 하한율 88% 공고와, 계정이 든 자리의 지역에 열리지 않은 공고는(ADR 0156 결정 4) 값이 없고, 기초금액이 없는 공고는 아직 계산하지 못했다. */
const NOT_OFFERED = '값 없음';
const NOT_YET = '계산 전';

async function signedInContext(browser: Browser, cookie: string): Promise<BrowserContext> {
  const separator = cookie.indexOf('=');
  const context = await browser.newContext();
  await context.addCookies([
    {
      name: cookie.slice(0, separator),
      value: cookie.slice(separator + 1),
      domain: '127.0.0.1',
      path: '/',
      httpOnly: true,
      secure: false,
      sameSite: 'Lax'
    }
  ]);
  return context;
}

/** 공고 줄 하나에 이 사장님이 받는 값이다(#1557). 줄의 숫자에는 `%`가 없어 붙여 돌려주고, 값이 없으면 그 자리의 글이다. */
async function valueFor(page: Page, organization: string): Promise<string> {
  const row = page
    .locator('#main-content')
    .locator('[data-slot="notice-row"]')
    .filter({ has: page.getByRole('button', { name: organization, exact: true }) })
    .first();
  await expect(row).toBeVisible();
  const cell = row.locator('[data-slot="notice-marks"]');
  await expect(cell.locator('[data-slot="skeleton"]')).toHaveCount(0);
  // 숫자 앞에는 무엇의 값인지 말하는 숨은 글(`추천`)이 한 줄로 먼저 온다.
  const text = await cell.innerText();
  const [percent] = /\d{2}\.\d{3}/u.exec(text) ?? [];
  return percent === undefined ? text.split('\n')[0]!.trim() : `${percent}%`;
}

/** 운영 목록에서 세 고객의 계정 번호를 찾는다. */
async function customerWorkspaces(operator: BrowserContext): Promise<Record<FirmKey, string>> {
  const listed = await operator.request.get(
    `${WEB_ORIGIN}${operatorCustomerV1Operations.listOperatorCustomers.buildPath({ path: undefined, query: { state: 'all' } })}`
  );
  expect(listed.status()).toBe(200);
  const { items: customers } =
    operatorCustomerV1Operations.listOperatorCustomers.successResponses[200].schema.parse(
      await listed.json()
    );
  const workspaceOf = (firm: FirmKey) => {
    const customer = customers.find((entry) => entry.loginEmails.includes(EMAILS[firm]));
    expect(customer, `${firm} 고객이 운영 목록에 있어야 한다`).toBeDefined();
    return customer!.workspaceId;
  };
  return { many: workspaceOf('many'), few: workspaceOf('few'), none: workspaceOf('none') };
}

async function openWork(page: Page): Promise<void> {
  await page.goto('/work');
  // 화면 밖에 숨겨 둔 이전 화면 사본(다시 열 때 쓰는 보존본)에도 같은 글이 있어 본문 안에서만 찾는다.
  await expect(
    page
      .locator('#main-content')
      .getByRole('button', { name: journey.auctions.floor90.organization, exact: true })
  ).toBeVisible();
}

test.describe.configure({ mode: 'serial' });

test.describe('새 업체 한 바퀴', () => {
  const contexts = new Map<FirmKey, BrowserContext>();
  const pages = new Map<FirmKey, Page>();
  let operator: BrowserContext;
  /** 이용권을 받은 뒤 화면에서 읽은 하한 90% 공고 값이다. 확장 검증이 같은 값인지 본다. */
  const shown: Partial<Record<FirmKey, string>> = {};

  test.beforeAll(async ({ browser }) => {
    for (const firm of FIRMS) {
      const context = await signedInContext(browser, requiredEnvironment(COOKIE_NAMES[firm]));
      contexts.set(firm, context);
      pages.set(firm, await context.newPage());
    }
    operator = await signedInContext(
      browser,
      requiredEnvironment('EATBID_E2E_SESSION_COOKIE_OPERATOR')
    );
  });

  test.afterAll(async () => {
    await Promise.all([...contexts.values(), operator].map((context) => context.close()));
  });

  test('세 사장님이 로그인해 각자 번호를 등록한다', async () => {
    for (const firm of FIRMS) {
      const page = pages.get(firm)!;
      await page.goto('/account');
      const start = page.getByRole('button', { name: '시작하기' });
      await hydrated(start);
      await start.click();
      const businessNumber = page.locator('#main-content').getByLabel('사업자등록번호');
      await businessNumber.fill(journey.firms[firm]);
      await page.getByRole('button', { name: '사업장 추가', exact: true }).click();
      // 첫 사업장을 등록하면 폼 자리가 등록한 사업장 목록으로 바뀐다.
      await expect(
        page.locator('#main-content [data-tile="biz"] [data-slot="tile-number"]')
      ).toHaveText('1곳');
    }
  });

  test('이용권이 없어도 업무 메뉴가 모두 열리고 넣을 공고의 값은 흐리게 가려진다', async () => {
    // 2026-12-19 사장님 결정 A안(#1157 — ADR 0089 사용자 결정 F를 뒤집음). 지역이 정해진 두 업체는 넣을 공고 목록이 보이고 값 칸만 가려진다.
    for (const firm of ['many', 'few'] as const) {
      const page = pages.get(firm)!;
      await page.goto('/work');
      await expect(page).toHaveURL(`${WEB_ORIGIN}/work`);
      const menu = page.getByRole('navigation', { name: '주 메뉴' });
      await expect(menu.getByRole('link')).toHaveText(['홈', '결과', '넣을 공고']);
      // 서버가 나눠 보낸 조각은 본문에 옮겨지기 전후로 잠깐 `body` 아래 숨은 칸에 남는다. 본문 안에서만 찾되, 본문에 둘이면 실패해야 하므로
      // 안내는 `.first()`로 고르지 않는다(#1304).
      const main = page.locator('#main-content');
      await expect(main.locator('[data-slot="locked-percent"]').first()).toBeVisible();
      await expect(main.locator('[data-slot="pass-missing"]')).toBeVisible();
    }
  });

  test('값 비전송(#1150): 이용권이 없는 동안 웹·확장 API 본문과 화면 HTML 어디에도 앞으로 넣을 값이 없다', async () => {
    // 기록 많은 업체는 이용권과 자리를 받으면 하한 90% 공고에 학습 값(journey.percents.many)을 받는다. 그 숫자가 이용권 전에는 어디에도 실리면 안
    // 된다 — 블러는 가짜 자리값 위에만 씌운다. 판정은 서버의 계정 이용권이라 요청에 무엇을 붙여도 열리지 않는다.
    const page = pages.get('many')!;
    const learned = journey.percents.many.replace('%', '');
    const bodies: string[] = [];
    const board = await page.request.get(
      `${WEB_ORIGIN}${myBidBoardV1Operations.getMyBidBoard.buildPath({
        path: undefined,
        query: {
          areaBasis: 'business',
          include: ['morning-habit', 'business-values', 'value-models']
        }
      })}`
    );
    expect(board.status()).toBe(200);
    bodies.push(await board.text());
    const listed = await page.request.get(
      `${WEB_ORIGIN}${meV1Operations.listMyBusinesses.buildPath({ path: undefined })}`
    );
    expect(listed.status()).toBe(200);
    const businesses = meV1Operations.listMyBusinesses.successResponses[200].schema.parse(
      await listed.json()
    );
    for (const business of businesses.businesses) {
      const value = await page.request.get(
        `${WEB_ORIGIN}${myBusinessBidValueV1Operations.getMyBusinessBidValue.buildPath({
          path: { businessId: business.businessId },
          query: {
            bidNo: journey.auctions.floor90.bidNo,
            include: ['business-value', 'auction-context', 'value-models']
          }
        })}`
      );
      expect(value.status()).toBe(200);
      bodies.push(await value.text());
    }
    // 사이트가 여는 화면의 HTML(hydration JSON 포함)도 본다. 이용권이 없어도 열리는 화면이다(#1157).
    const values = page.waitForResponse((response) => response.url().includes('/notice-values'));
    await page.goto('/work');
    bodies.push(await (await values).text());
    await expect(page.locator('#main-content [data-slot="locked-percent"]').first()).toBeVisible();
    bodies.push(await page.content());
    // 하한 90% 공고의 상세 화면도 본다. 줄을 누르면 카드가 서고, 카드의 학교 이름이 상세로 간다.
    await page
      .locator('#main-content')
      .getByRole('button', { name: journey.auctions.floor90.organization, exact: true })
      .first()
      .click();
    await page
      .locator('#main-content [data-slot="notice-card"]')
      .getByRole('link', { name: journey.auctions.floor90.organization, exact: true })
      .click();
    await expect(page).toHaveURL(/\/auctions\//u);
    // 값은 첫 칸을 펼친 표에 선다(#1181).
    const first = page.locator('#main-content [data-tile="roster"]');
    await first.locator('[data-slot="tile-toggle"]').click();
    await expect(first.locator('[data-value-locked]').first()).toBeVisible();
    bodies.push(await page.content());
    for (const body of bodies) expect(body.includes(learned)).toBe(false);
  });

  test('운영자가 세 고객에게 이용권을 준다', async () => {
    const workspaces = await customerWorkspaces(operator);
    for (const firm of FIRMS) {
      const granted = await operator.request.post(
        `${WEB_ORIGIN}${operatorAccountPassV1Operations.grantAccountPass.buildPath({ path: { workspaceId: workspaces[firm] } })}`,
        {
          headers: { origin: WEB_ORIGIN },
          data: { length: { kind: 'months', months: 1 }, reason: 'payment' }
        }
      );
      expect(granted.status(), `${firm} 이용권`).toBeLessThan(300);
    }
  });

  test('지난 투찰이 있는 두 업체는 이용권을 받으면 운영자 손을 거치지 않고 넣을 공고가 열린다', async () => {
    // 처음 보이는 목록은 최근 넣은 지역의 공고다(#1249).
    for (const firm of ['many', 'few'] as const) await openWork(pages.get(firm)!);
  });

  test('넣은 기록이 없는 업체는 운영자가 지역을 정하기 전에도 전국 공고를 본다', async () => {
    const page = pages.get('none')!;
    await openWork(page);
    await expect(page.locator('#main-content [data-chip="recent"]')).toHaveCount(0);
  });

  test('운영자가 기록 없는 업체를 지역 정할 목록에서 찾아 지역을 정한다', async () => {
    const unset = await operator.request.get(
      `${WEB_ORIGIN}${operatorBusinessAreaV1Operations.listOperatorUnsetBusinesses.buildPath({ path: undefined })}`
    );
    expect(unset.status()).toBe(200);
    // 응답은 계약 schema로 읽는다. 모양을 짐작해 캐스팅하면 계약이 바뀌어도 이 시험이 엉뚱한 자리에서 터진다.
    const { items: businesses } =
      operatorBusinessAreaV1Operations.listOperatorUnsetBusinesses.successResponses[200].schema.parse(
        await unset.json()
      );
    // 방금 가입한 번호가 운영자 할 일에 올라와야 한다. 지난 투찰이 있는 두 번호는 올라오지 않는다.
    const numbers = businesses.map((business) => business.businessNumber);
    expect(numbers).toContain(journey.firms.none);
    expect(numbers).not.toContain(journey.firms.many);
    expect(numbers).not.toContain(journey.firms.few);
    const target = businesses.find((business) => business.businessNumber === journey.firms.none)!;
    const saved = await operator.request.put(
      `${WEB_ORIGIN}${operatorBusinessAreaV1Operations.setOperatorBusinessAreas.buildPath({
        path: { workspaceId: target.workspaceId, businessId: target.registeredBusinessId }
      })}`,
      { headers: { origin: WEB_ORIGIN }, data: { codeValueIds: [journey.areaCodeValueId] } }
    );
    expect(saved.status()).toBe(200);

    await openWork(pages.get('none')!);
  });

  test('이용권이 있어도 자리에 들기 전에는 공고만 보이고 값은 없다', async () => {
    for (const firm of FIRMS) {
      const page = pages.get(firm)!;
      await openWork(page);
      expect(
        await valueFor(page, journey.auctions.floor90.organization),
        `${firm} 자리에 들기 전 값`
      ).toBe(NOT_OFFERED);
    }
  });

  test('운영자가 세 고객을 그 지역의 자리에 넣는다', async () => {
    const workspaces = await customerWorkspaces(operator);
    for (const firm of FIRMS) {
      const seated = await operator.request.post(
        `${WEB_ORIGIN}${operatorAccountSeatV1Operations.addOperatorAccountSeats.buildPath({ path: { workspaceId: workspaces[firm] } })}`,
        {
          headers: { origin: WEB_ORIGIN },
          data: { areaCodeValueIds: [journey.areaCodeValueId], items: [journey.seatItem] }
        }
      );
      expect(seated.status(), `${firm} 자리`).toBe(200);
    }
  });

  test('자리에 든 뒤 업체마다 다른 값이 보이고, 하한 88% 공고는 값을 드리지 않고, 기초금액 없는 공고는 계산 전이다', async () => {
    for (const firm of FIRMS) {
      const page = pages.get(firm)!;
      await openWork(page);
      const value = await valueFor(page, journey.auctions.floor90.organization);
      expect(value, `${firm} 하한 90% 값`).toMatch(PERCENT);
      // eatbid는 하한율 90% 공고에만 값을 낸다. 88% 공고는 이용권·출처와 상관없이 셋 모두 값을 드리지 않는다(ADR 0089 결정 1, #747).
      expect(
        await valueFor(page, journey.auctions.floor88.organization),
        `${firm} 하한 88% 값`
      ).toBe(NOT_OFFERED);
      shown[firm] = value;
    }
    // 기록 많은 업체는 자기 K2를 받고, K2가 없는 두 업체는 같은 목록의 다음 값을 넣은 횟수 순서로 받는다. 세 고객의 값은 모두 다르다(ADR 0156 결정 2).
    expect(shown).toEqual(journey.percents);
    expect(new Set(Object.values(shown)).size).toBe(FIRMS.length);
    // 기초금액 없는 공고는 셋 모두 그 공고 칸에서 계산 전이다.
    for (const firm of FIRMS) {
      expect(await valueFor(pages.get(firm)!, journey.auctions.floor90NoBase.organization)).toBe(
        NOT_YET
      );
    }

    const file = requiredEnvironment('EATBID_E2E_JOURNEY_VALUES_FILE');
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(shown));
  });
});
