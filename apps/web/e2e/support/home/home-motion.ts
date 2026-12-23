/** 화면이 실제로 움직였는지를 프레임마다 재는 시험 도구다. 누른 뒤의 모습만 보면 움직이지 않고 바로 바뀐 것과 구별되지 않는다(#1289). */
import type { Page } from '@playwright/test';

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

/** 앞과 뒤 사이에 둘은 더 보여야 움직인 것이다. 하나로 두면 값이 두 번에 나뉘어 바뀐 것을 움직임으로 센다. */
export const MOVING = 4;
const WATCH_MILLISECONDS = 1_000;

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
    if (how === 'box') return Object.values(element.getBoundingClientRect().toJSON()).join();
    return getComputedStyle(element, pseudo).getPropertyValue(how);
  };
  let frame = 0;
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
    frame = requestAnimationFrame(look);
  };
  look();
  Object.assign(window, {
    homeMotion: () => {
      cancelAnimationFrame(frame);
      return Object.fromEntries(
        Object.keys(probes).map((name) => [
          name,
          Math.max(0, ...[...(seen.get(name)?.values() ?? [])].map((looks) => looks.size))
        ])
      );
    }
  });
}

async function collect<P extends Probes>(page: Page): Promise<Seen<P>> {
  await page.waitForTimeout(WATCH_MILLISECONDS);
  return await page.evaluate(() => (window as unknown as { homeMotion: () => never }).homeMotion());
}

/** `act`를 하는 동안과 그 뒤 1초 동안 본다. */
export async function movementOf<const P extends Probes>(
  page: Page,
  probes: P,
  act: () => Promise<unknown>
): Promise<Seen<P>> {
  await page.evaluate(record, probes as Probes);
  await act();
  return await collect<P>(page);
}

/** 화면을 여는 처음부터 본다. */
export async function movementFromStart<const P extends Probes>(
  page: Page,
  probes: P,
  open: () => Promise<unknown>
): Promise<Seen<P>> {
  await page.addInitScript(record, probes as Probes);
  await open();
  return await collect<P>(page);
}
