/** `이번 달 낙찰` 칸을 여닫을 때 canvas에 그린 점의 자리를 프레임마다 모으는 시험 도구다. canvas는 문서에 흔적이 없어 그리는 호출을 듣는다(#1289). */
import type { Page } from '@playwright/test';

/** 점 하나의 한가운데와 색이다. */
export interface DrawnDot {
  readonly x: number;
  readonly y: number;
  readonly color: string;
}

export type DrawnFrame = readonly DrawnDot[];

/** 브라우저 안에서 돈다. 한 프레임은 지우기(`clearRect`)로 시작하고, 색마다 네모를 쌓은 뒤 칠한다(`fill`). */
function listen() {
  const flights: { x: number; y: number; color: string }[][][] = [];
  let pending: { x: number; y: number }[] = [];
  const pen = CanvasRenderingContext2D.prototype;
  const { clearRect, roundRect, fill } = pen;
  const drawn = new WeakMap<HTMLCanvasElement, (typeof flights)[number]>();
  const strayed: number[] = [];
  const flightOf = (canvas: HTMLCanvasElement) => {
    const known = drawn.get(canvas);
    if (known !== undefined) return known;
    const flight: (typeof flights)[number] = [];
    drawn.set(canvas, flight);
    flights.push(flight);
    return flight;
  };
  pen.clearRect = function (...box) {
    if (this.canvas.dataset['slot'] === 'dot-flight') {
      const frame: (typeof flights)[number][number] = [];
      const flight = flightOf(this.canvas);
      flight.push(frame);
      // 이 프레임의 일이 모두 끝난 뒤에 재야 눈에 보인 칸과 견준다. 점을 그린 뒤에 칸이 더 옮겨졌을 수 있다. 바쁜 기계에서 타이머가 다음 프레임보다
      // 늦게 돌면 칸은 이미 다음 자리에 있으므로 견주지 않는다. 점을 그리지 않고 canvas를 걷은 프레임도 마찬가지로 칸만 옮겨져 있다.
      window.setTimeout(() => {
        if (flight.at(-1) !== frame || !this.canvas.isConnected) return;
        const tile = document.querySelector('[data-tile="results"]')!.getBoundingClientRect();
        for (const { x, y } of frame)
          strayed.push(Math.max(tile.left - x, x - tile.right, tile.top - y, y - tile.bottom));
      });
    }
    clearRect.apply(this, box);
  };
  pen.roundRect = function (x, y, width, height, radius) {
    pending.push({ x: x + width / 2, y: y + height / 2 });
    roundRect.call(this, x, y, width, height, radius);
  };
  pen.fill = function () {
    if (this.canvas.dataset['slot'] === 'dot-flight') {
      const color = String(this.fillStyle);
      flightOf(this.canvas)
        .at(-1)
        ?.push(...pending.map((dot) => ({ ...dot, color })));
    }
    pending = [];
    Reflect.apply(fill, this, []);
  };
  Object.assign(window, { homeDots: flights, homeDotsStrayed: strayed });
}

/** 화면을 열기 전에 부른다. */
export async function listenToDots(page: Page): Promise<void> {
  await page.addInitScript(listen);
}

/** 지금까지의 여닫기마다 프레임 차례대로의 점이다. */
export async function drawnFlights(page: Page): Promise<readonly (readonly DrawnFrame[])[]> {
  return await page.evaluate(
    () =>
      (window as unknown as { homeDots: { x: number; y: number; color: string }[][][] }).homeDots
  );
}

/** 보인 프레임에서 점이 칸의 가장자리를 가장 멀리 넘은 거리(px)다. 모두 안에 있었으면 0보다 작다. */
export async function farthestOutside(page: Page): Promise<number> {
  return await page.evaluate(() =>
    (window as unknown as { homeDotsStrayed: number[] }).homeDotsStrayed.reduce(
      (most, distance) => Math.max(most, distance),
      Number.NEGATIVE_INFINITY
    )
  );
}

/** 마지막 여닫기의 처음과 끝 프레임이다. 점이 이천 개쯤이면 모든 프레임을 시험으로 옮기는 데만 몇 초가 걸린다. */
export async function lastFlight(page: Page): Promise<readonly DrawnFrame[]> {
  return await page.evaluate(() => {
    const flight = (window as unknown as { homeDots: DrawnFrame[][] }).homeDots.at(-1) ?? [];
    return [flight[0] ?? [], flight.at(-1) ?? []];
  });
}

/**
 * `flown`번 여닫은 뒤의 여닫기에서 점 하나라도 떠난 자리에서 `least`px 넘게 갈 때까지 기다린다. 프레임의 수로 기다리면 느린 기기에서는 점이 다 가도 그 수가
 * 되지 않는다.
 */
export async function movedBeyond(page: Page, flown: number, least: number): Promise<void> {
  await page.waitForFunction(
    ([nth, distance]) => {
      const flight = (window as unknown as { homeDots: DrawnFrame[][] }).homeDots[nth];
      const now = flight?.at(-1);
      return flight?.[0]?.some(({ x, y }, index) => {
        const dot = now?.[index];
        return dot !== undefined && Math.hypot(dot.x - x, dot.y - y) > distance;
      });
    },
    [flown, least] as const
  );
}

export const flying = (page: Page) => page.locator('[data-slot="dot-flight"]');

/** 네모 그림의 칸마다 한가운데다. 점이 떠나고 돌아올 자리다. */
export async function squaresOf(page: Page): Promise<readonly Omit<DrawnDot, 'color'>[]> {
  return await page.locator('[data-tile="results"] [data-slot="waffle"] > *').evaluateAll((all) =>
    all.map((square) => {
      const { x, y, width, height } = square.getBoundingClientRect();
      return { x: x + width / 2, y: y + height / 2 };
    })
  );
}

export interface CalendarDayBox {
  /** `12월 3일 목요일 개찰 5건, 낙찰 2건`. */
  readonly name: string;
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** 이번 달 달력에서 개찰이 있던 날의 이름과 네모다. */
export async function openedDays(page: Page): Promise<readonly CalendarDayBox[]> {
  return await page.locator('[data-expanded] [data-day]:not(:disabled)').evaluateAll((all) =>
    all.map((day) => {
      const { left, top, right, bottom } = day.getBoundingClientRect();
      return { name: day.getAttribute('aria-label') ?? '', left, top, right, bottom };
    })
  );
}
