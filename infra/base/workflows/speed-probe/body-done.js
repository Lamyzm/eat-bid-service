/**
 * @module 책임: 화면의 `본문 완료` 시각을 재는 브라우저 스크립트를 소유한다. CI의 첫 접속 예산 시험(`apps/web/e2e/first-visit-budget.spec.ts`)과 운영의
 * 배포 뒤 속도 점검(`probe.mjs`)이 같은 파일을 `addInitScript`로 문서보다 먼저 건다. 정의가 둘이면 CI에서 빠른 화면이 운영에서 느린 까닭을 두 숫자의
 * 차이에서 찾게 된다.
 */
window.eatbidSpeed = (() => {
  /** 셸이 모든 업무 화면에 주는 본문 자리다. 화면이 스스로 그리는 틀은 꼴마다 달라, 그것으로 고르면 새 꼴의 화면을 놓친다. */
  const PAGE = '[data-slot="workspace-page"]';
  const hasPage = () => (document.querySelector(PAGE)?.childElementCount ?? 0) > 0;
  const isDrawn = () => hasPage() && document.querySelector(`${PAGE} [data-slot="skeleton"]`) === null;

  /** 본문 자리의 뼈대가 마지막으로 사라진 때와 가장 늦은 LCP다. */
  let bodyDone = null;
  let lcp = 0;
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) lcp = Math.max(lcp, entry.startTime);
  }).observe({ type: "largest-contentful-paint", buffered: true });
  let waiting = true;
  const tick = () => {
    const ready = isDrawn();
    if (ready && waiting) bodyDone = performance.now();
    waiting = !ready;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  /**
   * 본문 완료는 HTML 완료, 마지막 뼈대가 사라진 때, 그 전에 시작한 마지막 `/api` 응답, LCP 가운데 가장 늦은 때다. 본문이 다 그려진 뒤에 시작한
   * 요청(주기적으로 다시 읽기)은 세지 않는다.
   */
  function readBody() {
    const [navigation] = performance.getEntriesByType("navigation");
    const skeletonGone = bodyDone ?? navigation.responseEnd;
    const reads = performance
      .getEntriesByType("resource")
      .map((entry) => ({ path: new URL(entry.name).pathname, entry }))
      .filter(({ path, entry }) => path.startsWith("/api/") && entry.startTime <= skeletonGone);
    const lastRead = Math.max(0, ...reads.map(({ entry }) => entry.responseEnd));
    return {
      firstByteMilliseconds: Math.round(navigation.responseStart),
      htmlMilliseconds: Math.round(navigation.responseEnd),
      apiMilliseconds: Math.round(lastRead),
      lcpMilliseconds: Math.round(lcp),
      bodyMilliseconds: Math.round(Math.max(navigation.responseEnd, skeletonGone, lastRead, lcp)),
      rows: document.querySelectorAll(`${PAGE} :is(li, tr, [role=row])`).length,
      reads: reads
        .map(({ path, entry }) => ({
          path,
          milliseconds: Math.round(entry.duration),
          startedAtMilliseconds: Math.round(entry.startTime),
        }))
        .sort((left, right) => right.milliseconds - left.milliseconds),
    };
  }

  /**
   * 펼침판에서 펼칠 수 있는 첫 칸을 누르고 펼친 내용이 다 보일 때까지의 시간을 잰다. 칸의 제목과 순서는 화면을 고칠 때마다 바뀌므로
   * `shared/ui/expand-board`가 붙이는 속성만 본다. 그런 칸이 없거나 눌러도 펼쳐지지 않으면 느린 것이 아니라 재지 못한 것이라 `null`이다.
   * 뼈대가 사라진 뒤 `settleMilliseconds` 동안 다시 나타나지 않아야 다 보인 것이다.
   */
  function openFirstTile({ settleMilliseconds, timeoutMilliseconds }) {
    const toggle = document.querySelector('[data-slot="board-tile"] [data-slot="tile-toggle"][aria-expanded="false"]');
    if (toggle === null) return Promise.resolve(null);
    const place = toggle.closest('[data-slot="board-tile"]');
    const start = performance.now();
    toggle.click();
    return new Promise((resolve) => {
      let readySince = null;
      const tick = () => {
        const now = performance.now();
        const isExpanded = place.hasAttribute("data-expanded");
        const isReady = isExpanded && place.querySelector('[data-slot="skeleton"]') === null;
        readySince = isReady ? (readySince ?? now) : null;
        const isTimedOut = now - start > timeoutMilliseconds;
        if (!isTimedOut && (readySince === null || now - readySince < settleMilliseconds)) {
          requestAnimationFrame(tick);
          return;
        }
        if (!isExpanded) return resolve(null);
        const done = readySince ?? now;
        resolve({
          tile: place.dataset.tile,
          bodyMilliseconds: Math.round(done - start),
          rows: place.querySelectorAll(":is(li, tr, [role=row])").length,
          reads: performance
            .getEntriesByType("resource")
            .filter((entry) => entry.startTime >= start && new URL(entry.name).pathname.startsWith("/api/"))
            .map((entry) => ({ path: new URL(entry.name).pathname, milliseconds: Math.round(entry.duration) })),
        });
      };
      requestAnimationFrame(tick);
    });
  }

  return { hasPage, isDrawn, readBody, openFirstTile };
})();
