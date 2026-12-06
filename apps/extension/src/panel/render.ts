/** @module 책임: 사이드 패널 화면의 DOM을 그리는 panel 칸의 진입 함수를 소유한다. */

/** 뼈대 조각이라 제목 하나만 그린다. 값 띄우기는 #270이 이 자리에 더한다. */
export function renderPanel(root: Element): void {
  const heading = root.ownerDocument.createElement('h1');
  heading.textContent = 'eatbid';
  root.replaceChildren(heading);
}
