/**
 * @module 책임: 시각 줄에서 눌러 고정한 시각 하나를 지킨다. 고정한 목록은 다시 누르기, Esc, 바깥 누르기로만 닫히고, 그동안 다른 시각은 가리켜도 뜨지 않는다.
 *
 * Base UI는 가리켜 뜬 판을 500ms 안에 누르면 열어 두고 그보다 늦게 누르면 닫는다. 목록을 보고 나서 누르는 사람에게는 누르는 순간 목록이 사라진다(#1546).
 */

export function pinOnChange({
  pinned,
  hour,
  isOpening,
  reason
}: {
  /** 지금 고정한 시각이다. */
  readonly pinned: number | null;
  /** 여닫히려는 판의 시각이다. */
  readonly hour: number;
  readonly isOpening: boolean;
  /** Base UI가 알려 주는 까닭이다. 가리키기(`trigger-hover`)와 누르기(`trigger-press`)만 고정과 상관있고 나머지는 막지 않는다. */
  readonly reason: string;
}): { readonly pinned: number | null; readonly isStopped: boolean } {
  if (reason === 'trigger-hover')
    return { pinned, isStopped: isOpening ? pinned !== null : pinned === hour };
  // 가리켜 뜬 판을 누르면 닫히려 한다. 닫지 않고 고정한다.
  if (reason === 'trigger-press' && pinned !== hour) return { pinned: hour, isStopped: !isOpening };
  return { pinned: !isOpening && pinned === hour ? null : pinned, isStopped: false };
}
