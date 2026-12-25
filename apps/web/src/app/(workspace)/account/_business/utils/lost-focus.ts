/** @module 책임: 초점을 가진 줄이나 폼이 화면에서 사라졌을 때 이어서 읽을 자리로 초점을 옮긴다. 다른 곳으로 간 초점은 빼앗지 않는다. */

/** 초점을 가진 요소가 사라지면 초점은 body처럼 `target`을 감싼 요소로 떨어진다. 그때만 옮긴다. */
export function takeLostFocus(target: HTMLElement | null | undefined): void {
  if (target != null && document.activeElement?.contains(target))
    target.focus({ preventScroll: true });
}
