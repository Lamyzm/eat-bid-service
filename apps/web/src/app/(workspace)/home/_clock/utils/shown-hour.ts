/**
 * @module 책임: 시각 줄에서 공고 목록이 뜬 시각 하나를 정한다. 가리켜 뜬 목록을 누르면 열린 채 고정되고, 고정한 동안에는 마우스가 어디를 지나도 바뀌지 않는다.
 *
 * Base UI는 가리켜 뜬 판을 500ms 안에 누르면 열어 두고 그보다 늦게 누르면 닫는다. 목록을 보고 나서 누르는 사람에게는 누르는 순간 목록이 사라진다(#1546).
 */

export type ShownHour = {
  readonly hour: number;
  /** 눌러서 열어 둔 목록이다. 다시 누르기, Esc, 바깥 누르기나 초점이 떠날 때 닫힌다. */
  readonly isPinned: boolean;
};

export function shownOnChange(
  shown: ShownHour | null,
  {
    hour,
    isOpening,
    reason
  }: {
    /** 여닫히려는 시각이다. */
    readonly hour: number;
    readonly isOpening: boolean;
    /** Base UI가 알려 주는 까닭이다. 누르기(`trigger-press`)와 가리키기(`trigger-hover`)만 따로 보고 나머지는 여닫힘 그대로 따른다. */
    readonly reason: string;
  }
): ShownHour | null {
  const isPinned = shown !== null && shown.isPinned;
  if (reason === 'trigger-press')
    return isPinned && shown.hour === hour ? null : { hour, isPinned: true };
  if (reason === 'trigger-hover' && isPinned) return shown;
  if (isOpening) return { hour, isPinned: false };
  // 다른 시각이 이미 떴으면 앞 목록이 뒤늦게 닫히는 것이다.
  return shown?.hour === hour ? null : shown;
}
