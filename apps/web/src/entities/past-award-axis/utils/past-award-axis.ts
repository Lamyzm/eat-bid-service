/**
 * @module 책임: 지난 낙찰 점 그림의 세로 위 끝(하한선 위 %p)과, 그 위 공고를 점 대신 세는 한 문장을 공고 상세와 학교 상세가 같은 규칙으로 쓰도록
 * 한 곳에서 소유한다(확정 시안 core9, #1117·#1131, 문장은 #1136 사장님 확정).
 */
import { formatCount } from '@/shared/lib/number-format';

/**
 * 세로축 위 끝(%p)이다. 확정 시안(core9 공고 상세·학교 상세)대로 하한선~+0.3%p로 고정한다. 학교마다 위 끝을 늘리면 멀리 떨어진 공고 하나 때문에
 * 하한선 가까이 몰린 나머지 점이 바닥에 깔려 읽히지 않았다(12-18 대조). 그 위 공고는 지우지 않고 한 문장으로 센다.
 */
export const PAST_TOP_PP = 0.3;

/** 하한선 위 %p 글(`0.0250`) 가운데 위 끝을 넘는 것의 수다. 값을 모르는 공고(null)는 세지 않는다. */
export function pastOverCount(gaps: readonly (string | null)[], top: number = PAST_TOP_PP): number {
  // 그림 좌표용 비교라 decimal 정밀도가 필요 없다. 위 끝과 같은 값은 그림 안에 선다.
  return gaps.filter((gap) => gap !== null && Number(gap) > top).length;
}

export interface PastOverflowInput {
  /** 위 끝을 넘게 낙찰된 공고 수다. */
  readonly awards: number;
  /** 그림에 넣은 자리를 그리는 사업장과 그 값 가운데 위 끝을 넘는 수다. 넣은 자리를 그리지 않는 그림은 null이다. */
  readonly own?: { readonly name: string; readonly count: number } | null;
  /** 크게 보기에서 확대해 위 끝이 바뀌면 그 값으로 말한다. */
  readonly top?: number;
}

/**
 * 그림 위 끝을 넘어 점으로 그리지 않은 것을 기호 없이 한 문장으로 말하되, 뜻이 끊기지 않는 자리에서 두 줄로 나눈다(`▲ +0.3%p 넘는 공고`는
 * 소리 내 읽기에서 막혔다, #1136). 그림 안 SVG 글은 줄바꿈이 없어 학교 상세는 두 줄로 그리고, HTML 줄은 이어 붙여 쓴다. 넘는 것이 없으면
 * null이다 — 줄은 부르는 쪽이 자리만 남겨 그림이 흔들리지 않게 한다.
 */
export function pastOverflowLines(input: PastOverflowInput): readonly [string, string] | null {
  const edge = `하한선보다 ${(input.top ?? PAST_TOP_PP).toFixed(1)}%p`;
  const own =
    input.own !== null && input.own !== undefined && input.own.count > 0 ? input.own : null;
  // `{업체} 내 값`은 소리 내 읽으면 "업체 안(內)의 값"으로 들려 `{업체}이 넣은 값`으로 쓴다(#1136 소리 내 읽기 리뷰).
  const ownText =
    own === null
      ? null
      : `${own.name}${subjectParticle(own.name)} 넣은 값 ${formatCount(own.count)}`;
  if (input.awards > 0 && ownText !== null) {
    return [
      `${edge} 넘게 낙찰된 ${formatCount(input.awards)}과`,
      `${ownText}은 그림에 나오지 않아요`
    ];
  }
  if (input.awards > 0) {
    return [`${edge} 넘게 낙찰된 ${formatCount(input.awards)}은`, '그림에 나오지 않아요'];
  }
  if (ownText !== null) return [`${ownText}은`, `${edge} 넘게 높아 그림에 나오지 않아요`];
  return null;
}

/** 위 두 줄을 이은 한 문장이다. 줄바꿈이 되는 HTML 줄과 낭독기 문장이 쓴다. */
export function pastOverflowText(input: PastOverflowInput): string | null {
  const lines = pastOverflowLines(input);
  return lines === null ? null : lines.join(' ');
}

/**
 * 이름 끝소리에 받침이 있으면 `이`, 없으면 `가`다(`여우비축산이`·`장유푸드가`). 끝의 닫는 괄호 묶음(`(합)`)은 그 안 끝 글자로 보고, 영문·숫자는
 * 읽는 소리로 가른다(L·M·N·R과 0·1·3·6·7·8은 받침 소리).
 */
function subjectParticle(name: string): '이' | '가' {
  const last = name
    .trim()
    .replace(/[)\]]+$/u, '')
    .at(-1);
  if (last === undefined) return '가';
  if (/[LMNRlmnr013678]/u.test(last)) return '이';
  const syllable = last.charCodeAt(0) - 0xac00;
  return syllable >= 0 && syllable <= 11171 && syllable % 28 !== 0 ? '이' : '가';
}
