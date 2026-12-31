/**
 * @module 책임: 사이드 패널이 쓰는 DOM 부품(요소·단추·그림 표지)을 만든다. 패널 상태와 글은 모르고 꼴만 소유한다. 글은 늘 글자로만 끼운다 — 업체와 학교
 * 이름은 바깥 자료라 HTML로 읽히면 안 된다.
 */
export type Children = (Node | string | null)[];

export function element<Tag extends keyof HTMLElementTagNameMap>(
  document: Document,
  tag: Tag,
  attributes: { readonly className?: string; readonly testId?: string } = {},
  children: Children = [],
): HTMLElementTagNameMap[Tag] {
  const node = document.createElement(tag);
  if (attributes.className !== undefined) node.className = attributes.className;
  if (attributes.testId !== undefined) node.dataset.testid = attributes.testId;
  node.append(...children.filter((child): child is Node | string => child !== null));
  return node;
}

/**
 * 단추다. `testId`는 시험만 쓰는 이름이 아니다 — 다시 그린 뒤 초점을 돌려줄 단추를 이 이름으로 찾으므로(`focus.ts`의 `giveFocusBack`) 빼면
 * 키보드 초점이 사라진다.
 */
export function button(document: Document, children: Children, onClick: () => void, className: string, testId: string): HTMLButtonElement {
  const node = element(document, 'button', { className, testId }, children);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

/** 눈에는 보이지 않고 읽는 도구만 읽는 글이다. */
export function hidden(document: Document, text: string): HTMLElement {
  return element(document, 'span', { className: 'sr' }, [text]);
}

const SVG = 'http://www.w3.org/2000/svg';

export function svg(document: Document, tag: string, attributes: Readonly<Record<string, string | number>>, children: readonly (Node | string)[] = []): SVGElement {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  node.append(...children);
  return node;
}

const ICONS = {
  /** 패널을 떠나 사이트를 여는 단추에 붙는다. 그 자리에서 끝나는 동작으로 읽히지 않게 한다. */
  out: 'M7 17 17 7M9 7h8v8',
  plus: 'M12 5v14M5 12h14',
  close: 'm6 6 12 12M18 6 6 18',
  check: 'm5 12.5 4.5 4.5L19 7.5',
} as const;

export function icon(document: Document, name: keyof typeof ICONS, size: number): SVGElement {
  return svg(document, 'svg', { viewBox: '0 0 24 24', width: size, height: size, class: 'ic', 'aria-hidden': 'true' }, [svg(document, 'path', { d: ICONS[name] })]);
}
