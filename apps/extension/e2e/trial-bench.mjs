/**
 * @module 책임: 체험 계정으로 로그인한 시험 크롬 하나를 연다. 사이트 화면과 확장 패널이 같은 로그인을 쓰고, 가짜 eaT에 공고를 띄워 패널이 그 사업장에 보이는 답을 읽는다.
 *
 * 세션 쿠키는 이 프로세스와 크롬의 메모리에만 둔다. 파일에 적지 않고, 화면에 찍는 글이나 오류 문장에도 넣지 않는다.
 */
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { launchWalledExtension, openPanelFor } from "./walled-browser.mjs";

/** 체험 세션은 10분 뒤에 끝난다. 공고를 하나 보는 사이에 끝나지 않게 그보다 먼저 새로 받는다. */
const RENEW_AFTER_MILLISECONDS = 8 * 60_000;
const PANEL_DEADLINE_MILLISECONDS = 30_000;
/** 크롬 사이드 패널의 처음 폭이다. 패널을 보통 탭으로 열어도 고객이 보는 배치와 같게 한다. */
const PANEL_VIEWPORT = { width: 360, height: 760 };

/**
 * 쿠키가 디스크에 남지 않는 프로필이다. 크롬은 만료를 적지 않은 쿠키도 프로필의 쿠키 파일에 적는다. 그 파일의 자리에 폴더를 먼저 만들어 두면 파일을 열지 못해
 * 쿠키를 메모리에만 둔다. 이 동작이 바뀌면 `trial-bench.spec.ts`가 실패한다.
 */
async function createProfile() {
  const directory = await mkdtemp(path.join(tmpdir(), "eatbid-trial-"));
  await mkdir(path.join(directory, "Default/Network/Cookies"), { recursive: true });
  await mkdir(path.join(directory, "Default/Cookies"));
  return directory;
}

/** `Set-Cookie` 줄 하나다. 지우라는 줄이면 null이다. 만료는 옮기지 않는다. 언제 새로 받을지는 시험대가 정한다. */
function cookieOf(line, origin) {
  const [pair = "", ...attributes] = line.split(";").map((part) => part.trim());
  const at = pair.indexOf("=");
  if (at < 1 || attributes.some((attribute) => /^max-age=0$/iu.test(attribute))) return null;
  return { name: pair.slice(0, at), value: pair.slice(at + 1), url: origin, httpOnly: true, sameSite: /** @type {const} */ ("Lax") };
}

/** @param {import("@playwright/test").Locator} node */
const textIfShown = async (node) => ((await node.count()) === 0 ? null : node.first().innerText());

/** 패널이 다 모은 뒤 맨 위에 보이는 답이다. 값이 아니면 `percent`와 `won`이 null이고, `reason`에 상태 사전의 표지가 있다. */
async function readPanel(panel) {
  const body = panel.locator('[data-testid="panel-body"]:not([data-state="checking"])');
  await body.waitFor({ timeout: PANEL_DEADLINE_MILLISECONDS });
  const marked = body.locator("[data-state]");
  return {
    state: await body.getAttribute("data-state"),
    reason: (await marked.count()) === 0 ? null : await marked.first().getAttribute("data-state"),
    percent: await textIfShown(body.getByTestId("panel-percent")),
    won: await textIfShown(body.getByTestId("panel-won")),
  };
}

/** 아래 칸까지 다 채워진 패널을 찍는다. 기다려도 비어 있는 칸이 남으면 그대로 찍고 false를 준다. */
async function photographPanel(panel, file) {
  const complete = await panel.locator(".sk").first().waitFor({ state: "detached", timeout: PANEL_DEADLINE_MILLISECONDS }).then(() => true, () => false);
  // 숫자가 하나씩 들어오는 움직임은 끝난 모습으로 찍는다.
  await panel.screenshot({ path: file, animations: "disabled" });
  return complete;
}

/** 고객이 하듯 넣기를 누르고 가짜 eaT의 칸을 다시 읽는다. `bidButtonPresses`는 입찰 단추가 눌린 횟수라 늘 0이어야 한다. */
async function fillFromPanel(eat, panel) {
  await panel.getByTestId("panel-fill").click();
  // 결과 줄은 누르기 전에도 빈 채로 있다. 결과가 적힌 뒤에만 읽는다.
  const compare = panel.locator('[data-testid="panel-compare"][data-result]');
  await compare.waitFor({ timeout: PANEL_DEADLINE_MILLISECONDS });
  return {
    result: await compare.getAttribute("data-result"),
    amount: await eat.getByTestId("fake-amount").inputValue(),
    bidRate: await eat.getByTestId("fake-bid-rate").innerText(),
    bidButtonPresses: await eat.evaluate(() => /** @type {{ fakeEatBidButtonPresses?: number }} */ (window).fakeEatBidButtonPresses ?? null),
  };
}

/**
 * @param {{
 *   siteOrigin: string,
 *   fakeEatOrigin: string,
 *   extensionDirectory: string,
 *   requestCookies: () => Promise<readonly string[]>,
 *   renewAfterMilliseconds?: number,
 * } & import("@playwright/test").LaunchOptions & import("@playwright/test").BrowserContextOptions} input
 *   `requestCookies`는 체험 세션을 새로 만들어 `Set-Cookie` 줄들을 준다. 새로 받으면 앞의 세션은 끝난다.
 */
export async function openTrialBench({ siteOrigin, fakeEatOrigin, extensionDirectory, requestCookies, renewAfterMilliseconds = RENEW_AFTER_MILLISECONDS, ...options }) {
  const profileDirectory = await createProfile();
  // 크롬이 끝난 직후에는 Windows가 프로필 파일을 잠깐 더 잡고 있다.
  const removeProfile = () => rm(profileDirectory, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  const browser = await launchWalledExtension({ ...options, extensionDirectory, siteOrigin, profileDirectory }).catch(async (error) => {
    await removeProfile();
    throw error;
  });
  const { context, outsideRequests } = browser;
  let signedInAt = Number.NEGATIVE_INFINITY;

  /** 로그인이 끝날 때가 되었으면 새로 받아 쿠키를 바꾼다. 오래 걸리는 일의 사이마다 부른다. */
  async function keepSignedIn() {
    if (performance.now() - signedInAt < renewAfterMilliseconds) return;
    const cookies = (await requestCookies()).map((line) => cookieOf(line, siteOrigin)).filter((cookie) => cookie !== null);
    if (cookies.length === 0) throw new Error("체험 세션을 받지 못했습니다");
    await context.addCookies(cookies).catch(() => {
      // Playwright의 오류 문장에는 넘긴 쿠키가 들어갈 수 있어 옮기지 않는다.
      throw new Error("체험 세션을 시험 크롬에 넣지 못했습니다");
    });
    signedInAt = performance.now();
  }

  async function close() {
    await context.close();
    await removeProfile();
  }

  /**
   * 그 업체로 로그인한 가짜 eaT에 공고 상세를 띄우고 패널을 연다. 기초금액은 사이트에 실린 공고의 것과 같아야 한다. 패널이 둘을 견준다.
   *
   * @param {{ firmName: string, businessNumber: string, bidNo: string, baseAmount: string }} notice
   */
  async function openNotice({ firmName, businessNumber, bidNo, baseAmount }) {
    await keepSignedIn();
    const eat = await context.newPage();
    await eat.goto(`${fakeEatOrigin}/eat/detail?${new URLSearchParams({ firm: firmName, brno: businessNumber, bidNo, base: baseAmount })}`);
    const panel = await openPanelFor(browser, eat);
    await panel.setViewportSize(PANEL_VIEWPORT);
    return {
      eat,
      panel,
      read: () => readPanel(panel),
      /** @param {string} file */
      photograph: (file) => photographPanel(panel, file),
      fill: () => fillFromPanel(eat, panel),
      close: async () => {
        await panel.close();
        await eat.close();
      },
    };
  }

  try {
    await keepSignedIn();
  } catch (error) {
    await close();
    throw error;
  }
  return { context, profileDirectory, outsideRequests, keepSignedIn, openNotice, close };
}
