import { describe, expect, test } from 'bun:test';

import { Temporal } from '@eatbid/domain';

import {
  flowRuns,
  formatCount,
  formatEokWon,
  formatFlowNumber,
  formatPercent,
  formatPercentPointDelta,
  formatPercentPointGap,
  formatSharePercent,
  formatTimeLeft,
  formatBidValuePercent,
  formatValuePercent,
  formatWon,
  groupDigits,
  isTimeLeftSoon,
  truncatedRate,
  roundedRate
} from './number-format';

describe('숫자 표기 주인(number-format)', () => {
  test('세 자리마다 쉼표를 넣고 소수부·부호는 그대로 둔다', () => {
    expect(groupDigits('1234567')).toBe('1,234,567');
    expect(groupDigits('-1234.5678')).toBe('-1,234.5678');
    expect(groupDigits(BigInt('12345678901234567890'))).toBe('12,345,678,901,234,567,890');
    expect(groupDigits(999)).toBe('999');
  });

  test('숫자가 아닌 글은 손대지 않는다', () => {
    expect(groupDigits('—')).toBe('—');
  });

  test('건·원·% 단위를 붙인다', () => {
    expect(formatCount(1200)).toBe('1,200건');
    expect(formatCount(3, '곳')).toBe('3곳');
    expect(formatWon('7761885')).toBe('7,761,885원');
    expect(formatPercent('89.685')).toBe('89.685%');
  });

  test('큰 합계 금액은 만 원에서 반올림해 억과 만으로 끊는다', () => {
    expect(formatEokWon('183191234.00')).toBe('1억 8,319만 원');
    expect(formatEokWon('300000000')).toBe('3억 원');
    expect(formatEokWon('99995000')).toBe('1억 원');
    expect(formatEokWon('18354999')).toBe('1,835만 원');
    expect(formatEokWon('9999')).toBe('9,999원');
    expect(formatEokWon('0.00')).toBe('0원');
  });

  test('높고 낮음을 문장이 말하는 자리의 %p는 부호 없이 소수 셋이다', () => {
    expect(formatPercentPointGap('0.1910')).toBe('0.191%p');
    expect(formatPercentPointGap('-0.4239')).toBe('0.424%p');
  });

  test('값의 %는 소수 셋으로 맞추고 Number를 거치지 않는다', () => {
    expect(formatValuePercent('90.111')).toBe('90.111%');
    expect(formatValuePercent('90')).toBe('90.000%');
    expect(formatValuePercent('89.6855')).toBe('89.686%');
    expect(formatValuePercent('89.6854999')).toBe('89.685%');
    expect(formatValuePercent('99.9995')).toBe('100.000%');
  });

  test('eatbid 값 %는 eaT 칸 옆 표시처럼 셋째 자리에서 버리고 끝 0은 남긴다(#1058)', () => {
    expect(formatBidValuePercent('88.5859')).toBe('88.585%');
    expect(formatBidValuePercent('89.2170')).toBe('89.217%');
    expect(formatBidValuePercent('88.4')).toBe('88.400%');
    expect(formatBidValuePercent('90')).toBe('90.000%');
    // 반올림이면 100.000%가 되는 값도 넘기지 않는다.
    expect(formatBidValuePercent('99.9999')).toBe('99.999%');
    expect(() => formatBidValuePercent('-1.2')).toThrow(RangeError);
  });

  test('화면에 보이는 자리까지의 십진 글자는 eatbid 값은 버리고 나머지 값은 반올림한다', () => {
    expect(truncatedRate('90.8699')).toBe('90.869');
    expect(truncatedRate('90')).toBe('90.000');
    expect(roundedRate('90.8756')).toBe('90.876');
    expect(roundedRate('90')).toBe('90.000');
    for (const value of ['88.4', '89.6855', '99.9999'])
      expect([formatBidValuePercent(value), formatValuePercent(value)]).toEqual([
        `${truncatedRate(value)}%`,
        `${roundedRate(value)}%`
      ]);
  });

  test('%p는 부호를 늘 붙이고 빼기는 U+2212다', () => {
    expect(formatPercentPointDelta('-0.19')).toBe('\u22120.190%p');
    expect(formatPercentPointDelta('0.025')).toBe('+0.025%p');
    expect(formatPercentPointDelta('+1.2')).toBe('+1.200%p');
    expect(formatPercentPointDelta('0')).toBe('0.000%p');
    expect(formatPercentPointDelta('-0.0001')).toBe('0.000%p');
  });

  test('값이 아닌 비율은 정수 %이고 10% 아래만 소수 하나다', () => {
    expect(formatSharePercent('45.3')).toBe('45%');
    expect(formatSharePercent('1.63')).toBe('1.6%');
    expect(formatSharePercent('9.94')).toBe('9.9%');
    expect(formatSharePercent('9.96')).toBe('10%');
    expect(formatSharePercent('9.5')).toBe('9.5%');
    expect(formatSharePercent('10.4')).toBe('10%');
    expect(formatSharePercent('0')).toBe('0.0%');
    expect(formatSharePercent('100')).toBe('100%');
  });

  test('원은 반올림 없이 정확히 세 자리 쉼표다', () => {
    expect(formatWon('15858160')).toBe('15,858,160원');
  });

  test('남은 시간은 세 꼴이고 분 아래는 버린다', () => {
    expect(formatTimeLeft(Temporal.Duration.from({ hours: 50, minutes: 5 }))).toBe(
      '2일 2시간 남음'
    );
    expect(formatTimeLeft(Temporal.Duration.from({ hours: 3, minutes: 7, seconds: 59 }))).toBe(
      '3시간 7분 남음'
    );
    expect(formatTimeLeft(Temporal.Duration.from({ hours: 1 }))).toBe('1시간 0분 남음');
    expect(formatTimeLeft(Temporal.Duration.from({ minutes: 29, seconds: 59 }))).toBe('29분 남음');
    expect(formatTimeLeft(Temporal.Duration.from({ seconds: -30 }))).toBe('0분 남음');
  });

  test('30분 안이면 곧 마감이다', () => {
    expect(isTimeLeftSoon(Temporal.Duration.from({ minutes: 29, seconds: 59 }))).toBe(true);
    expect(isTimeLeftSoon(Temporal.Duration.from({ minutes: 30 }))).toBe(false);
  });
});

/** 굴러가는 숫자 부품이 그리는 글자다. 부품은 Intl 자리 나눔에 같은 옵션을 넘기므로 여기서 같은 길로 이어 붙인다. */
/** 굴러가는 숫자 부품이 그리는 글자다. 부품은 Intl이 나눈 자리를 그린다. */
function rolledText(text: string): string {
  return flowRuns(text)
    .map((run) => {
      if (run.kind === 'text') return run.text;
      // Intl은 십진 문자열을 그대로 받는다(Chrome 106+). 시험 실행기의 타입이 number만 받아 단언한다.
      const digits = new Intl.NumberFormat('ko-KR', run.format).format(
        run.value as unknown as number
      );
      return `${run.prefix}${digits}${run.suffix}`;
    })
    .join('');
}

describe('굴러가는 숫자 표기', () => {
  test('값 하나는 글자 표기 함수와 같은 글자다', () => {
    expect(formatFlowNumber('88.6419', { kind: 'value-percent' })).toBe('88.642%');
    expect(formatFlowNumber('88.5859', { kind: 'bid-value-percent' })).toBe('88.585%');
    expect(formatFlowNumber(1234, { kind: 'count', unit: '건' })).toBe('1,234건');
    expect(formatFlowNumber('7761885', { kind: 'won' })).toBe('7,761,885원');
  });

  test('굴러가는 자리를 이으면 보통 글자와 같다', () => {
    for (const text of [
      '0',
      '164',
      '1,234건',
      '7,761,885원',
      '1억 8,319만 원',
      '3억 원',
      '88.400%',
      '\u22120.190%p',
      '+0.025%p',
      '2시간 5분',
      '17분 09초',
      '11:00에 23건',
      '2026년 12월',
      '개찰 57건 중 낙찰 9건',
      '오늘은 끝',
      ''
    ]) {
      expect(rolledText(text)).toBe(text);
      expect(
        flowRuns(text)
          .map((run) => run.text)
          .join('')
      ).toBe(text);
    }
  });

  test('글이 바뀌어도 앞말과 단위가 같은 숫자끼리 이어진다', () => {
    const keys = (text: string) =>
      flowRuns(text).flatMap((run) => (run.kind === 'number' ? [run.key] : []));
    expect(keys('2시간 5분')).toEqual(['/시간/0', '/분/0']);
    expect(keys('59분')).toEqual(['/분/0']);
    expect(keys('하한 위 7건, 하한미달 1건')).toEqual(['하한 위/건/0', '하한미달/건/0']);
    expect(keys('낙찰 5건, 하한 위 22건')).toEqual(['낙찰/건/0', '하한 위/건/0']);
    expect(keys('3건 7건')).toEqual(['/건/0', '/건/1']);
  });
});
