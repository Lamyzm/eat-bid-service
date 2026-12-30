/**
 * @module 책임: 계정의 사업장 칸 수와 등록한 사업장 수를 화면 글(`6/5`·`1곳 초과`·`빈 칸 2`)과 막대 조각으로 옮긴다(PDR-0044). 목록·고객 한
 * 명·계정 켜기 폼이 같은 함수를 써야 같은 계정이 같은 말로 보인다.
 */

/** `slots`가 null이면 칸 수를 정하지 않은 계정이다. 그런 계정은 칸을 넘었는지 묻지 않는다. */
export interface SlotUse {
  readonly slots: number | null;
  readonly used: number;
}

export type SlotSegmentKind = 'used' | 'empty' | 'over';

export interface SlotSegment {
  readonly kind: SlotSegmentKind;
  /** 막대에서 차지하는 칸 수다. 조각 폭은 이 수에 비례한다. */
  readonly weight: number;
}

/** 이 수까지는 한 칸이 한 조각이다. 넘으면 칸 하나가 너무 가늘어 종류마다 한 조각으로 합친다. */
const MAX_SINGLE_SEGMENTS = 20;

export const SLOTS_UNSET_TEXT = '칸 수 정하지 않음';

export function overCountOf({ slots, used }: SlotUse): number {
  return slots === null ? 0 : Math.max(0, used - slots);
}

/** 칸 수를 정했으면 `6/5`, 아니면 `4곳`이다. */
export function slotCountText({ slots, used }: SlotUse): string {
  return slots === null ? `${used}곳` : `${used}/${slots}`;
}

export function overText(over: number): string {
  return `${over}곳 초과`;
}

/** 칸 수를 정하는 폼의 첫 값이다. 정한 적이 없으면 등록한 사업장 수에서 시작하고, 한 곳도 없으면 1이다. */
export function initialSlotsOf({ slots, used }: SlotUse): number {
  return slots ?? Math.max(1, used);
}

/** 칸 수를 고르는 동안 등록한 사업장과 견준 글이다(`등록 3곳 · 1곳 초과`·`등록 3곳 · 빈 칸 2`). 칸을 비운 동안은 등록한 수만 말한다. */
export function slotUseText({ slots, used }: SlotUse): string {
  const registered = `등록 ${used}곳`;
  if (slots === null) return registered;
  if (used > slots) return `${registered} · ${overText(used - slots)}`;
  return `${registered} · ${used === slots ? '빈 칸 없음' : `빈 칸 ${slots - used}`}`;
}

/** 칸 수를 바꾼 기록 한 줄이다. 처음 정한 줄에는 앞의 수가 없다. */
export function slotChangeText(change: {
  readonly slots: number;
  readonly previousSlots: number | null;
}): string {
  return change.previousSlots === null
    ? `${change.slots}칸으로 정함`
    : `${change.previousSlots}칸 → ${change.slots}칸`;
}

/** 막대를 보지 않는 사람이 듣는 글이다. `6/5`는 `5분의 6`처럼 읽혀 뜻이 사라진다. */
export function slotReadingText({ slots, used }: SlotUse): string {
  if (slots === null) return `등록한 사업장 ${used}곳, ${SLOTS_UNSET_TEXT}`;
  return `등록한 사업장 ${used}곳, 칸 수 ${slots}`;
}

export function slotSegmentsOf(slots: number, used: number): readonly SlotSegment[] {
  const over = overCountOf({ slots, used });
  const counts: readonly SlotSegment[] = [
    { kind: 'used', weight: used - over },
    { kind: 'empty', weight: Math.max(0, slots - used) },
    { kind: 'over', weight: over }
  ];
  const shown = counts.filter((segment) => segment.weight > 0);
  if (Math.max(slots, used) > MAX_SINGLE_SEGMENTS) return shown;
  return shown.flatMap((segment) =>
    Array.from({ length: segment.weight }, () => ({ kind: segment.kind, weight: 1 }))
  );
}
