/** @module 책임: 고객 화면 하나를 새 탭으로 열어 뜨는 시간, 오류, 화면의 글과 사진을 모은다. 무엇이 이상한지는 판정하지 않는다. */
import path from "node:path";

const OPEN_DEADLINE_MILLISECONDS = 30_000;
/** 화면이 계속 새 소식을 읽으면 요청이 끊기지 않는다. 그때는 이만큼 기다리고 본다. */
const SETTLE_MILLISECONDS = 8_000;
const SLOW_REQUESTS = 3;

/** 화면의 묶음 파일이다. 배포마다 한 번 받고 브라우저에 남아, 느린 요청을 찾을 때는 자리만 차지한다. */
const isBundle = (url) => new URL(url).pathname.startsWith("/_next/static/");
const withoutIds = (url) => new URL(url).pathname.replaceAll(/\/\d+(?=\/|$)/gu, "/{id}");

/**
 * @param {import("@playwright/test").BrowserContext} context
 * @param {{ siteOrigin: string, name: string, path: string, file: string, directory: string, collect?: (page: import("@playwright/test").Page) => Promise<unknown> }} screen
 *   `collect`는 화면을 닫기 전에 더 읽을 것이 있을 때 준다.
 */
export async function lookAtScreen(context, { siteOrigin, name, path: address, file, directory, collect }) {
  const page = await context.newPage();
  const requests = [];
  const failures = [];
  const refusedWrites = [];
  const pageErrors = [];
  const isSite = (url) => new URL(url).origin === siteOrigin;
  page.on("requestfinished", (request) => {
    if (isSite(request.url()) && !isBundle(request.url())) requests.push({ path: withoutIds(request.url()), milliseconds: Math.round(request.timing().responseEnd) });
  });
  page.on("requestfailed", (request) => {
    // 화면을 옮기면 미리 받던 요청이 끊긴다. 고객에게는 오류가 아니다.
    const reason = request.failure()?.errorText ?? "";
    if (isSite(request.url()) && reason !== "net::ERR_ABORTED") failures.push(`${withoutIds(request.url())} ${reason}`);
  });
  page.on("response", (response) => {
    if (!isSite(response.url()) || response.status() < 400) return;
    const method = response.request().method();
    // 체험 세션은 읽기 전용이라 서버가 쓰기를 403으로 거절한다.
    const kind = method !== "GET" && response.status() === 403 ? refusedWrites : failures;
    kind.push(`${method} ${withoutIds(response.url())} ${response.status()}`);
  });
  page.on("pageerror", (error) => pageErrors.push(error.message.slice(0, 300)));
  page.on("console", (message) => {
    // 못 받은 요청은 위에서 주소와 함께 적었다.
    if (message.type() === "error" && !message.text().startsWith("Failed to load resource")) pageErrors.push(message.text().slice(0, 300));
  });
  await page.addInitScript(() => {
    window.customerCheckPaint = 0;
    new PerformanceObserver((list) => {
      window.customerCheckPaint = list.getEntries().at(-1)?.startTime ?? window.customerCheckPaint;
    }).observe({ type: "largest-contentful-paint", buffered: true });
  });

  try {
    const response = await page.goto(`${siteOrigin}${address}`, { timeout: OPEN_DEADLINE_MILLISECONDS });
    await page.waitForLoadState("networkidle", { timeout: SETTLE_MILLISECONDS }).catch(() => undefined);
    const seen = await page.evaluate(() => {
      const main = document.querySelector("#main-content") ?? document.body;
      return { text: main.innerText, paint: Math.round(window.customerCheckPaint), overflow: document.documentElement.scrollWidth - window.innerWidth };
    });
    await page.screenshot({ path: path.join(directory, file) });
    return {
      name,
      address,
      file,
      status: response?.status() ?? null,
      landedOn: new URL(page.url()).pathname,
      ...seen,
      slowest: requests.toSorted((left, right) => right.milliseconds - left.milliseconds).slice(0, SLOW_REQUESTS),
      failures,
      refusedWrites,
      pageErrors,
      collected: await collect?.(page),
    };
  } finally {
    await page.close();
  }
}
