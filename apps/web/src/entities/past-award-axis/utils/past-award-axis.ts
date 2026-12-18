/**
 * @module 책임: 지난 낙찰 점 그림의 세로 위 끝(하한선 위 %p)과, 그 위 공고를 점 대신 세는 한 줄을 공고 상세와 학교 상세가 같은 규칙으로 쓰도록
 * 한 곳에서 소유한다(확정 시안 core9, #1117·#1131).
 */
import { formatCount } from '@/shared/lib/number-format';

/**
 * 세로축 위 끝(%p)이다. 확정 시안(core9 공고 상세·학교 상세)대로 하한선~+0.3%p로 고정한다. 학교마다 위 끝을 늘리면 멀리 떨어진 공고 하나 때문에
 * 하한선 가까이 몰린 나머지 점이 바닥에 깔려 읽히지 않았다(12-18 대조). 그 위 공고는 지우지 않고 한 줄로 센다.
 */
export const PAST_TOP_PP = 0.3;

/** 하한선 위 %p 글(`0.0250`) 가운데 위 끝을 넘는 것의 수다. 값을 모르는 공고(null)는 세지 않는다. */
export function pastOverCount(gaps: readonly (string | null)[], top: number = PAST_TOP_PP): number {
  // 그림 좌표용 비교라 decimal 정밀도가 필요 없다. 위 끝과 같은 값은 그림 안에 선다.
  return gaps.filter((gap) => gap !== null && Number(gap) > top).length;
}

/** 그림 위 끝을 넘어 점 대신 건수로만 말하는 공고 한 줄이다. 크게 보기에서 확대해 위 끝이 바뀌면 그 값으로 말한다. */
export function pastOverflowText(over: number, top: number = PAST_TOP_PP): string {
  const edge = `+${top.toFixed(1)}%p`;
  return over === 0 ? `${edge} 넘는 공고 없음` : `▲ ${edge} 넘는 공고 ${formatCount(over)}`;
}
