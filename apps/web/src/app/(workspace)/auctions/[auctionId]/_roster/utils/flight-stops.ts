/**
 * @module 책임: 화면에 그려진 업체의 점(`data-flight`)이 지금 어디에 있고 움직임이 끝나면 어디에 서는지 읽는다. 칸이 커지는 중에도 끝자리를 알아야 하므로 끝자리는
 * transform을 뺀 배치에서 센다.
 */
import type { FlightStop } from './flight';

const DOTS = '[data-flight]';
const LIST_VIEW = '[data-slot="tile-sheet-scroll"]';

interface Corner {
  readonly x: number;
  readonly y: number;
}

/** 지금 보이는 자리다. 움직이는 중이면 움직인 만큼 옮겨진 자리다. */
export function shownStops(root: ParentNode): readonly FlightStop[] {
  return dotsIn(root).flatMap((dot) => {
    const { left, top, width, height } = dot.getBoundingClientRect();
    return stopOf(dot, { x: left + width / 2, y: top + height / 2 }, width / 2);
  });
}

/** 움직임이 끝난 뒤의 자리다. */
export function restingStops(root: ParentNode): readonly FlightStop[] {
  return dotsIn(root).flatMap((dot) => {
    if (dot instanceof SVGCircleElement) {
      const frame = dot.ownerSVGElement?.parentElement;
      const scale = dot.getCTM();
      if (!frame || scale === null) return [];
      const { x, y } = restingCorner(frame);
      const unit = scale.a;
      const center = { x: x + dot.cx.baseVal.value * unit, y: y + dot.cy.baseVal.value * unit };
      return stopOf(dot, center, dot.r.baseVal.value * unit);
    }
    if (!(dot instanceof HTMLElement)) return [];
    const { x, y } = restingCorner(dot);
    const { width, height } = dot.getBoundingClientRect();
    return stopOf(dot, { x: x + width / 2, y: y + height / 2 }, width / 2);
  });
}

function stopOf(dot: Element, center: Corner, radius: number): readonly FlightStop[] {
  const key = dot.getAttribute('data-flight');
  if (key === null || radius === 0) return [];
  const style = getComputedStyle(dot);
  const color = dot instanceof SVGElement ? style.fill : style.backgroundColor;
  return [{ key, ...center, radius, color, opacity: 1 }];
}

/** 명단이 한 화면보다 길면 지금 보이는 줄의 점만 고른다. */
function dotsIn(root: ParentNode): readonly Element[] {
  const dots = [...root.querySelectorAll(DOTS)];
  const view = root.querySelector(LIST_VIEW);
  if (view === null) return dots;
  const { top, bottom } = view.getBoundingClientRect();
  const head = view.querySelector('thead')?.getBoundingClientRect().height ?? 0;
  return dots.filter((dot) => {
    if (!view.contains(dot)) return true;
    const box = dot.getBoundingClientRect();
    return box.top >= top + head && box.bottom <= bottom;
  });
}

function restingCorner(start: HTMLElement): Corner {
  let x = 0;
  let y = 0;
  for (let node: HTMLElement | null = start; node !== null; ) {
    x += node.offsetLeft;
    y += node.offsetTop;
    if (getComputedStyle(node).position === 'fixed') return { x, y };
    const parent: Element | null = node.offsetParent;
    // 배치의 부모까지 올라가며 그 사이에 밀어 둔 만큼을 뺀다.
    for (let up = node.parentElement; up !== null; up = up === parent ? null : up.parentElement) {
      x -= up.scrollLeft;
      y -= up.scrollTop;
    }
    if (!(parent instanceof HTMLElement)) return { x, y };
    x += parent.clientLeft;
    y += parent.clientTop;
    node = parent;
  }
  return { x, y };
}
