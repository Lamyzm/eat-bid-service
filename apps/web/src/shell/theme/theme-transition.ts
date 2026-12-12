/** @module 책임: View Transition 지원 여부에 맞춰 theme 변경을 실행한다(OS 움직임 줄이기 설정은 보지 않는다, #863). */
/**
 * 명암·색상 테마 변경을 pointer 원점의 원형 reveal로 표시한다.
 * View Transitions API가 없으면 즉시 적용하며 keyframe은 전역 style이 소유한다.
 */
export function startThemeTransition(
  apply: () => void,
  origin?: { readonly clientX: number; readonly clientY: number }
): void {
  const root = document.documentElement;
  if (!document.startViewTransition) {
    apply();
    return;
  }
  if (origin) {
    root.style.setProperty('--x', `${origin.clientX}px`);
    root.style.setProperty('--y', `${origin.clientY}px`);
  }
  document.startViewTransition(apply);
}
