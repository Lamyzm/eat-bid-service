/** @module 책임: 마감이나 개찰까지 남은 시간의 글 — 분까지 쓰는 `2시간 5분`, 초까지 세는 `17분 59초` — 을 정한다. */
const MINUTE = 60_000;

/** 남은 시간을 분까지 쓴다: `18분`, `2시간 5분`. 초가 남으면 올린다 — 10:42:30의 11:00은 `18분`이다. */
export function leftMinutesText(milliseconds: number): string {
  const total = Math.max(1, Math.ceil(milliseconds / MINUTE));
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (hours === 0) return `${minutes}분`;
  return minutes === 0 ? `${hours}시간` : `${hours}시간 ${minutes}분`;
}

/** 초까지 세는 남은 시간이다: `17분`과 `59초`. 초는 굴리지 않고 글자만 바꾸므로 나누어 준다. */
export interface LeftClock {
  readonly minutes: string;
  readonly seconds: string;
}

export function leftClock(milliseconds: number): LeftClock {
  const total = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return {
    minutes: hours === 0 ? `${minutes}분` : `${hours}시간 ${minutes}분`,
    seconds: `${String(total % 60).padStart(2, '0')}초`
  };
}
