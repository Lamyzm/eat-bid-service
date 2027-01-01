/** @module 책임: 누른 단추가 목록을 바꾸면서 사라질 때 초점이 돌아갈 자리 — 공고 목록의 이름 — 를 정한다. 그대로 두면 초점이 문서 맨 앞으로 간다. */

export const NOTICES_HEADING = 'notices-heading';

/** 목록의 이름은 어느 거름에서도 서 있다. 화면은 움직이지 않는다. */
export function focusNoticesHeading() {
  document.getElementById(NOTICES_HEADING)?.focus({ preventScroll: true });
}
