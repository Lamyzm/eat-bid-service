/**
 * @module 책임: 긴 표에서 처음 몇 줄 뒤의 줄에 다는 접힘 꼴을 소유한다. 서버가 그리는 표와 client 펼침 단추(`more-rows`)가 같은 열림 표지
 * (`group/more`의 `data-open`)를 본다 — client 모듈의 값을 서버가 import하면 client reference가 되어 따로 둔다.
 */

/** 닫혀 있으면 숨고 열리면 표 줄로 선다. */
export const FOLDED_ROW = 'hidden group-data-[open=true]/more:table-row';

/** 목록 꼴(li)의 접힘이다. 열리면 flex로 선다. */
export const FOLDED_ITEM = 'hidden group-data-[open=true]/more:flex';
