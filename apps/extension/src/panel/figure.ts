/**
 * @module 책임: 칸의 크기에 맞춰 그리는 그림(지난 낙찰 눈금자, 달마다 막대)의 틀을 소유한다 — 칸의 폭과 높이를 재고, 크기가 바뀌면 다시 그린다. 그림은
 * 모두 옆이나 아래의 글이 같은 사실을 말하므로 읽는 도구에서는 뺀다.
 */
import { element, svg } from './dom';

export type Draw = (width: number, height: number) => readonly SVGElement[];

const drawings = new WeakMap<Element, Draw>();
const observers = new WeakMap<Document, ResizeObserver>();

/** 이보다 작은 칸에는 글자가 들어가지 않아 그리지 않는다. */
const SMALLEST = 16;

function draw(figure: Element): void {
  const width = figure.clientWidth;
  const height = figure.clientHeight;
  if (width < SMALLEST || height < SMALLEST) return;
  figure.replaceChildren(svg(figure.ownerDocument, 'svg', { viewBox: `0 0 ${width} ${height}` }, drawings.get(figure)?.(width, height) ?? []));
}

function observerOf(document: Document): ResizeObserver {
  const known = observers.get(document);
  if (known !== undefined) return known;
  const fresh = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      if (target.isConnected) draw(target);
      else fresh.unobserve(target);
    }
  });
  observers.set(document, fresh);
  return fresh;
}

/** 붙인 뒤 첫 그리기 전에 크기를 재어 그린다. 빈 그림이 먼저 보이지 않는다. */
export function figure(document: Document, className: string, drawing: Draw): HTMLElement {
  const node = element(document, 'div', { className: `fig ${className}` });
  node.setAttribute('aria-hidden', 'true');
  drawings.set(node, drawing);
  observerOf(document).observe(node);
  return node;
}
