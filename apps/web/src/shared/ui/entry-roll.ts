/**
 * @module 책임: 화면에 처음 들어올 때 칸의 큰 숫자를 한 바퀴 굴릴지 정한다. 켜고 끄는 자리, 이미 들어왔던 화면, 뒤로 가기로 돌아온 문서를 여기서만 본다.
 * 값이 바뀔 때의 굴림과는 상관없다(#1289).
 */

/** 화면에 처음 들어올 때의 굴림을 끄려면 여기만 `false`로 바꾼다. 칸을 펼칠 때의 굴림은 그대로다. */
const ROLLS_ON_ENTRY: boolean = true;

/** 이 문서에서 한 번 들어온 화면이다. 다른 화면에 다녀오는 사이 화면이 지워져 새로 서도 숫자를 다시 굴리지 않는다. */
const entered = new Set<string>();

export function isFirstEntry(screen: string): boolean {
  return ROLLS_ON_ENTRY && !entered.has(screen);
}

export function markEntered(screen: string): void {
  entered.add(screen);
}

/**
 * 뒤로 가기나 앞으로 가기로 문서를 다시 받았으면 첫 그림 전에 `html`에 표지를 단다(root layout). 첫 굴림은 CSS가 첫 프레임부터 돌리므로, 화면 코드가 붙은
 * 뒤에 막으면 이미 돌다가 끊긴다. 표지를 보고 첫 움직임을 끄는 것은 `expand-board.css`다.
 */
export const RETURN_MARK_SCRIPT =
  "try{if(performance.getEntriesByType('navigation')[0].type==='back_forward')document.documentElement.setAttribute('data-returning','')}catch(_){}";
