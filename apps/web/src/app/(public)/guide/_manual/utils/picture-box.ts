/** @module 책임: 사진 위 한 자리를 사진 크기에 대한 비율로 적는 꼴과, 그 자리를 CSS 위치로 바꾸는 계산을 소유한다(#1633). */

/** 사진의 왼쪽·위·너비·높이를 1로 본 자리다. */
export type PictureBox = readonly [left: number, top: number, width: number, height: number];
/** 같은 단위로 적은 한 점이다. */
export type PicturePoint = readonly [left: number, top: number];

export function percent(ratio: number): string {
  return `${Number((ratio * 100).toFixed(3))}%`;
}

export function boxStyle([left, top, width, height]: PictureBox) {
  return {
    left: percent(left),
    top: percent(top),
    width: percent(width),
    height: percent(height)
  };
}

/** 자리 안의 한 점이다. 커서가 단추 글자를 가리지 않게 오른쪽 아래를 고른다. */
export function pointIn(
  [left, top, width, height]: PictureBox,
  across = 0.9,
  down = 0.74
): PicturePoint {
  return [left + width * across, top + height * down];
}
