/** @module 책임: 사이드 패널 화면의 DOM을 그리는 panel 칸의 진입 함수를 소유한다. */

/** 패널이 바깥에 부탁하는 일이다. 크롬 API는 진입점이 넘기고 panel 칸은 모른다. */
export interface PanelActions {
  openPractice(): void;
}

/** 뼈대 조각이라 제목과 연습 화면 단추만 그린다. 값 띄우기는 #270이 이 자리에 더한다. */
export function renderPanel(root: Element, actions: PanelActions): void {
  const document = root.ownerDocument;
  const heading = document.createElement('h1');
  heading.textContent = 'eatbid';
  const practice = document.createElement('button');
  practice.type = 'button';
  practice.textContent = '연습 화면';
  practice.addEventListener('click', () => actions.openPractice());
  root.replaceChildren(heading, practice);
}
