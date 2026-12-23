/**
 * @module 책임: 사이드 패널이 쓰는 DOM 부품(요소·단추·바깥 열기 표지·꺾쇠)을 만든다. 패널 상태와 글은 모르고 꼴만 소유한다.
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
 * 단추다. `testId`는 시험만 쓰는 이름이 아니다 — 다시 그린 뒤 초점을 돌려줄 단추를 이 이름으로 찾으므로(`render.ts`의 `giveFocusBack`) 빼면
 * 키보드 초점이 사라진다.
 */
export function button(document: Document, children: Children, onClick: () => void, className: string, testId: string): HTMLButtonElement {
  const node = element(document, 'button', { className: `btn ${className}`, testId }, children);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

/** 패널을 떠나 사이트를 여는 단추의 바깥 열기 표지다. 그 자리에서 끝나는 동작으로 읽히지 않게 한다. */
export function outIcon(document: Document): SVGElement {
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('width', '18');
  icon.setAttribute('height', '18');
  icon.setAttribute('aria-hidden', 'true');
  icon.setAttribute('class', 'out');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M14 5h5v5M19 5l-8 8M18 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h4');
  icon.append(path);
  return icon;
}

/** 사이트로 옮겨 가는 글 단추의 꺾쇠다(부품판 `.lnk` 꼴). */
export function chevron(document: Document): SVGElement {
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 16 16');
  icon.setAttribute('width', '14');
  icon.setAttribute('height', '14');
  icon.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M6 4l4 4-4 4');
  icon.append(path);
  return icon;
}
