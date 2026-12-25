/**
 * @module 책임: 자리나 크기가 바뀌는 움직임이 함께 쓰는 곡선을 JS에 준다. 처음에 빠르고 끝에 천천히 서며, 같은 곡선이라 칸·줄·숫자·점이 함께 움직여도 따로
 * 놀지 않는다(#1289). CSS가 쓰는 값은 `--motion-easing-settle`이고, 두 값이 같은지는 시험이 본다.
 */

/** Motion과 점을 옮기는 계산이 받는 꼴이다. */
export const SETTLE_CURVE = [0.25, 0.95, 0.25, 1] as const;

/** 브라우저 기본 애니메이션(`Element.animate`)이 받는 꼴이다. */
export const SETTLE_EASING = `cubic-bezier(${SETTLE_CURVE.join(', ')})`;
