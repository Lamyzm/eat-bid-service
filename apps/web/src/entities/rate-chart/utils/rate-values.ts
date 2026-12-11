/**
 * @module 책임: 투찰률 그래프에 들어오는 공고 한 줄의 자료형과, 기초금액 대비 % 문자열을 정수 천분의 일 단위로 바꿔 비교·차이·평균을
 * 어긋남 없이 내는 셈을 소유한다.
 *
 * 비율은 계약의 `percentage-points` 문자열(소수 셋째 자리)로 받는다. 하한과 내 값의 차이는 0.010%p 단위로 갈리므로 Number
 * 소수로 빼면 끝자리가 흔들린다(AGENTS 15). 그래서 값은 0.001%p를 1로 센 정수로만 셈하고, 그림의 좌표로 옮길 때만 수로 쓴다.
 */
import type { Temporal } from '@eatbid/domain';

/** 기초금액 대비 %다. 계약의 `PercentagePoints` wire와 같은 꼴이고 value는 소수 셋째 자리 문자열이다(예: `89.290`). */
export type BaseRelativeRate = {
  readonly value: string;
  readonly unit: 'percentage-points';
};

/**
 * 공고 하나(공고 × 고른 사업장) 줄이다. 공고 장부(#307) 한 줄에서 이 그래프가 쓰는 칸만 받는다.
 *
 * 하한미달은 따로 받지 않고 내 값이 이 공고 하한보다 낮은지로 정한다 — 하한미달의 정의가 그것이라 두 칸을 받으면 어긋날 수 있다.
 */
export type RateNotice = {
  /** 공고 장부의 줄 식별자(내부 숫자 ID 문자열)다. 그림 안 열쇠와 점 흩뿌림의 씨앗으로만 쓴다. */
  readonly id: string;
  /** 개찰일(한국 날짜)이다. 어느 달 칸에 놓일지와 칸 안 가로 위치를 정한다. */
  readonly closedOn: Temporal.PlainDate;
  /** 툴팁 앞에 붙는 이름(학교 이름 등)이다. 없으면 날짜부터 쓴다. */
  readonly label: string | null;
  /** 이 공고 하한(개찰 때 정해진 값)이다. */
  readonly floor: BaseRelativeRate;
  /** 낙찰 값(하한 위 최저)이다. 유찰이면 null이다. */
  readonly winning: BaseRelativeRate | null;
  /** 고른 사업장이 넣은 값이다. 안 넣었으면 null이다. */
  readonly mine: BaseRelativeRate | null;
  /** 고른 사업장이 이 공고를 땄는지다. 낙찰 값과 값이 같아도 다른 업체일 수 있어 장부가 준 사실을 그대로 받는다. */
  readonly mineWon: boolean;
};

/** 0.001%p를 1로 센 정수다. */
export type Milli = number;

const RATE_TEXT = /^(\d{1,3})\.(\d{3})$/;

/** `89.290` → 89290. 셋째 자리가 아닌 값은 계약 밖이라 그림을 그리지 않고 던진다. */
export function milliOf(rate: BaseRelativeRate): Milli {
  const match = RATE_TEXT.exec(rate.value);
  if (match === null)
    throw new Error(`투찰률 그래프는 소수 셋째 자리 비율만 받는다: ${rate.value}`);
  return Number(match[1]) * 1000 + Number(match[2]);
}

/** 89290 → `89.290`. */
export function milliText(value: Milli): string {
  const whole = Math.floor(value / 1000);
  return `${whole}.${String(value - whole * 1000).padStart(3, '0')}`;
}

/** 내 값이 이 공고 하한보다 낮다. 같으면 하한 위다(eaT 하한은 그 값 이상이 유효). */
export function isBelowFloor(notice: RateNotice): boolean {
  return notice.mine !== null && milliOf(notice.mine) < milliOf(notice.floor);
}

/** 하한미달 공고의 `하한 − 내 값`이다. 하한 위면 null이다. */
export function belowFloorDepth(notice: RateNotice): Milli | null {
  if (notice.mine === null) return null;
  const depth = milliOf(notice.floor) - milliOf(notice.mine);
  return depth > 0 ? depth : null;
}

/**
 * 내 값이 이 공고 하한에서 이만큼 넘게 떨어지면 동떨어진 값이다(5%p). 원천에는 금액을 한 자리 빼고 넣은 실제 투찰(사정률 9%대)이
 * 그대로 있다(#788, ADR 0053). 그 값 하나가 평균을 끌고 축을 8~96%로 늘리면 하한 둘레 0.0x%p 차이가 읽히지 않는다. 지역 하한
 * 띠는 2~3%p 폭이고 정상 투찰은 그 둘레라 5%p 밖은 판단 재료가 아니다. 값은 지우지 않는다 — 하한미달 수와 값 표에는 그대로 든다.
 */
export const FAR_FROM_FLOOR: Milli = 5_000;

/** 내 값이 이 공고 하한에서 `FAR_FROM_FLOOR`보다 멀다. 평균과 그래프 축을 정할 때만 뺀다. */
export function isFarFromFloor(notice: RateNotice): boolean {
  return (
    notice.mine !== null && Math.abs(milliOf(notice.mine) - milliOf(notice.floor)) > FAR_FROM_FLOOR
  );
}

/** 평균에서 동떨어진 값을 뺐다는 근거 줄이다(`하한에서 5%p 넘게 떨어진 값 1건 제외`). */
export function farExcludedText(count: number): string {
  return `하한에서 ${FAR_FROM_FLOOR / 1000}%p 넘게 떨어진 값 ${count}건 제외`;
}

/** 달 칸 툴팁의 같은 사실이다. 툴팁에는 평균이 여럿이라 무엇에서 뺐는지 말한다. */
export function farExcludedSentence(count: number): string {
  return `하한에서 ${FAR_FROM_FLOOR / 1000}%p 넘게 떨어진 값 ${count}건은 내 값 평균에서 뺐어요`;
}

/** `하한보다 0.040%p 아래`. 공고 상세·결과와 같은 말이다(ui-words). */
export function belowFloorText(depth: Milli): string {
  return `하한보다 ${milliText(depth)}%p 아래`;
}

/** 정수 평균을 반올림(0.5는 올림)한다. 합은 2^53 아래라 정수 나눗셈이 정확하다. */
export function averageMilli(values: readonly Milli[]): Milli | null {
  if (values.length === 0) return null;
  const sum = values.reduce((total, value) => total + value, 0);
  return Math.floor((2 * sum + values.length) / (2 * values.length));
}

/** `2026년 12월 4일`. */
export function dayText(date: Temporal.PlainDate): string {
  return `${date.year}년 ${date.month}월 ${date.day}일`;
}

/** `2026년 12월`. */
export function monthText(month: Temporal.PlainYearMonth): string {
  return `${month.year}년 ${month.month}월`;
}
