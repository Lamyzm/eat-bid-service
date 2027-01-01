/**
 * @module 책임: 그림이 시작하는 로고의 막대와 점의 꼴, 그리고 칸 안에서 차지하는 몫을 소유한다. 첫 HTML의 로고(SVG)와 이어 그리는 canvas가 같은 수를
 * 써서 canvas가 이어받아도 튀지 않는다. 네모 293개가 빈틈없이 채울 수 있게 로고 32칸 격자(막대 8×20, 점 8×8)를 1.125배로 키워 정수 칸에 맞췄다.
 */
export const LOGO = { width: 22.5, height: 23 } as const;
export const LOGO_PARTS = [
  { x: 0, y: 0, width: 9, height: 23, radius: 3.375 },
  { x: 13.5, y: 14, width: 9, height: 9, radius: 2.8 }
] as const;
/** 로고가 칸의 높이와 폭에서 차지하는 몫의 상한이다. 같은 수를 `opening-replay.css`의 첫 로고가 쓴다. */
export const LOGO_SHARE = { height: 0.72, width: 0.8 } as const;
