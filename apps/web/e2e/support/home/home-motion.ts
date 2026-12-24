/** 화면이 실제로 움직였는지를 프레임마다 재는 시험 도구다. 누른 뒤의 모습만 보면 움직이지 않고 바로 바뀐 것과 구별되지 않는다(#1289). */
import { expect, type Page } from '@playwright/test';

/**
 * 무엇을 재는가. `box`는 보이는 네모, `digits`는 굴러가는 숫자(NumberFlow) 안의 자리, `text`는 문서의 글자이고, 나머지는 계산된 CSS 속성 이름이다.
 * `selector` 끝의 `::before`·`::after`는 그 가짜 요소를 잰다.
 */
interface Probe {
  readonly selector: string;
  readonly read: 'box' | 'digits' | 'text' | (string & {});
}

type Probes = Readonly<Record<string, Probe>>;

/** 요소 하나가 보인 서로 다른 모습의 수다. 바로 바뀌면 둘(앞과 뒤)이고, 그 사이를 지나면 셋을 넘는다. */
export type Seen<P extends Probes> = Readonly<Record<keyof P, number>>;

/** 처음 보이는 숫자의 자리마다 도는 숫자 띠다(`flow-number`의 `arrive`). */
export const FIRST_ROLL = {
  selector: '[data-slot="tile-number"] [data-digit]::before',
  read: 'transform'
} as const;

/** 앞과 뒤 사이에 둘은 더 보여야 움직인 것이다. 하나로 두면 값이 두 번에 나뉘어 바뀐 것을 움직임으로 센다. */
export const MOVING = 4;
const SLOW_RATE = 0.2;
const LONGEST_WATCH = 6_000;
const SETTLED_MILLISECONDS = 1_000;

/** 브라우저 안에서 돈다. 프레임마다 모든 자리를 읽어 요소마다 지나간 모습을 모은다. */
function record(probes: Probes) {
  const seen = new Map<string, Map<Element, Set<string>>>();
  const digitsOf = (element: Element) =>
    [...(element.shadowRoot?.querySelectorAll('.digit__num') ?? [])]
      .map((digit) => getComputedStyle(digit).transform)
      .join();
  const read = (element: Element, how: string, pseudo?: string) => {
    if (how === 'digits') return digitsOf(element);
    if (how === 'text') return element.textContent ?? '';
    // 서로 지우는 두 움직임의 합에는 소수점 아래 먼 자리의 오차가 남는다.
    if (how === 'box')
      return Object.values<number>(element.getBoundingClientRect().toJSON())
        .map((length) => length.toFixed(2))
        .join();
    return getComputedStyle(element, pseudo).getPropertyValue(how);
  };
  const look = () => {
    for (const [name, { selector, read: how }] of Object.entries(probes)) {
      const [target = '', pseudo] = selector.split(/(?=::)/);
      const elements = seen.get(name) ?? new Map<Element, Set<string>>();
      seen.set(name, elements);
      for (const element of document.querySelectorAll(target)) {
        const looks = elements.get(element) ?? new Set<string>();
        elements.set(element, looks.add(read(element, how, pseudo)));
      }
    }
    requestAnimationFrame(look);
  };
  look();
  Object.assign(window, {
    homeMotion: () =>
      Object.fromEntries(
        Object.keys(probes).map((name) => [
          name,
          Math.max(0, ...[...(seen.get(name)?.values() ?? [])].map((looks) => looks.size))
        ])
      )
  });
}

function looksSoFar() {
  return (window as unknown as { homeMotion: () => Record<string, number> }).homeMotion();
}

/** 브라우저의 재생 속도를 낮춰 놓고 `run`을 한다. 바쁜 기계에서는 0.24초짜리 움직임이 프레임 두셋에 끝나 바로 바뀐 것과 구별되지 않는다. */
export async function slowly<T>(page: Page, run: () => Promise<T>): Promise<T> {
  const client = await page.context().newCDPSession(page);
  await client.send('Animation.enable');
  await client.send('Animation.setPlaybackRate', { playbackRate: SLOW_RATE });
  try {
    return await run();
  } finally {
    await client.send('Animation.setPlaybackRate', { playbackRate: 1 });
    await client.detach();
  }
}

/** 잰 것이 모두 움직일 때까지 본다. 움직이지 않는 것이 있으면 시간을 다 쓰고 그때까지 본 모습의 수를 돌려준다. */
async function untilAllMoved<P extends Probes>(page: Page): Promise<Seen<P>> {
  await page
    .waitForFunction(
      (moving) =>
        Object.values(
          (window as unknown as { homeMotion: () => Record<string, number> }).homeMotion()
        ).every((looks) => looks >= moving),
      MOVING,
      { timeout: LONGEST_WATCH }
    )
    .catch(() => undefined);
  return (await page.evaluate(looksSoFar)) as Seen<P>;
}

/** `act`를 하는 동안과 그 뒤에 움직인 것을 느린 재생으로 본다. */
export async function movementOf<const P extends Probes>(
  page: Page,
  probes: P,
  act: () => Promise<unknown>
): Promise<Seen<P>> {
  return await slowly(page, async () => {
    await page.evaluate(record, probes as Probes);
    await act();
    return await untilAllMoved<P>(page);
  });
}

/** 화면을 여는 처음부터 느린 재생으로 본다. */
export async function movementFromStart<const P extends Probes>(
  page: Page,
  probes: P,
  open: () => Promise<unknown>
): Promise<Seen<P>> {
  return await slowly(page, async () => {
    await page.addInitScript(record, probes as Probes);
    await open();
    return await untilAllMoved<P>(page);
  });
}

/** 움직이지 않아야 하는 것을 본다. 제 속도로 두고 `act`가 끝난 뒤에도 움직임이 다 끝날 때까지 지켜본다. */
export async function looksDuring<const P extends Probes>(
  page: Page,
  probes: P,
  act: () => Promise<unknown>
): Promise<Seen<P>> {
  await page.evaluate(record, probes as Probes);
  await act();
  await page.waitForTimeout(SETTLED_MILLISECONDS);
  return (await page.evaluate(looksSoFar)) as Seen<P>;
}

/** 끝이 있는 움직임이 모두 끝날 때까지 기다린다. */
export async function still(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(
        () => document.getAnimations().filter((it) => it.playState === 'running').length
      )
    )
    .toBe(0);
}

/** 지금부터의 화면 밀림(CLS)을 더해 둔다. `except`에 맞는 상자의 자리만 바뀐 것은 세지 않는다. */
export async function watchShifts(page: Page, except?: string): Promise<() => Promise<number>> {
  await page.evaluate((excepted) => {
    const seen = { shifted: 0 };
    Object.assign(window, { homeShifts: seen });
    const isExcepted = ({ node }: { readonly node: Node | null }) =>
      excepted !== undefined && node instanceof Element && node.matches(excepted);
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & {
        readonly value: number;
        readonly sources: readonly { readonly node: Node | null }[];
      })[])
        if (entry.sources.length === 0 || !entry.sources.every(isExcepted))
          seen.shifted += entry.value;
    }).observe({ type: 'layout-shift' });
  }, except);
  return () =>
    page.evaluate(
      () => (window as unknown as { homeShifts: { shifted: number } }).homeShifts.shifted
    );
}

/** `act`를 하는 동안 `within` 안에서 움직임이 돌고 있던 프레임의 수다. 굴러가는 숫자는 그림자 안에서 돌아 요소가 있는지로 본다. */
export async function framesInMotion(
  page: Page,
  within: string,
  act: () => Promise<unknown>
): Promise<number> {
  await page.evaluate((selector) => {
    const seen = { moving: 0 };
    Object.assign(window, { homeFrames: seen });
    const look = () => {
      const place = document.querySelector(selector);
      const isRunning = place
        ?.getAnimations({ subtree: true })
        .some((animation) => animation.playState === 'running');
      if (isRunning || place?.querySelector('number-flow-react')) seen.moving += 1;
      requestAnimationFrame(look);
    };
    look();
  }, within);
  await act();
  return await page.evaluate(
    () => (window as unknown as { homeFrames: { moving: number } }).homeFrames.moving
  );
}

/** 지금부터 `selector`가 새 각도로 돌기 시작한 횟수를 센다. */
export async function countTurns(page: Page, selector: string): Promise<() => Promise<number>> {
  await page.evaluate((target) => {
    const seen = { turns: 0 };
    Object.assign(window, { homeTurns: seen });
    document.addEventListener('transitionrun', (event) => {
      if (event.propertyName === 'rotate' && (event.target as Element).matches(target))
        seen.turns += 1;
    });
  }, selector);
  return () =>
    page.evaluate(() => (window as unknown as { homeTurns: { turns: number } }).homeTurns.turns);
}

/**
 * 지금부터 `selector`의 요소마다 새로 시작한 움직임을 센다. 차례는 문서에 놓인 차례다. 한꺼번에 온 소식을 한 번에 묶어 움직이는지를 본다.
 */
export async function countRuns(page: Page, selector: string): Promise<() => Promise<number[]>> {
  await page.evaluate((target) => {
    const seen = new Map<Element, Set<Animation>>();
    const look = () => {
      for (const element of document.querySelectorAll(target)) {
        const runs = seen.get(element) ?? new Set<Animation>();
        seen.set(element, runs);
        for (const run of element.getAnimations()) runs.add(run);
      }
      requestAnimationFrame(look);
    };
    look();
    Object.assign(window, {
      [`homeRuns ${target}`]: () =>
        [...document.querySelectorAll(target)].map((element) => seen.get(element)?.size ?? 0)
    });
  }, selector);
  return () =>
    page.evaluate(
      (target) =>
        (window as unknown as Record<string, () => number[]>)[`homeRuns ${target}`]?.() ?? [],
      selector
    );
}
