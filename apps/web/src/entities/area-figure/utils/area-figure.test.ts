import { describe, expect, test } from 'bun:test';

import {
  aboveFloorAnswer,
  aboveFloorText,
  areaFullTitle,
  areaTitle,
  belowFloorText,
  participantsText,
  ratioToPercent,
  splitAreaLabel,
  tooFewReason
} from './area-figure';

const pp = (value: string) => ({ value, unit: 'percentage-points' as const });
const figure = (value: string) =>
  belowFloorText({
    kind: 'value',
    value: { value, unit: 'ratio' },
    belowFloorBidCount: 1,
    bidCount: 2,
    count: 60
  });

describe('지역 숫자 칸 글(area-figure)', () => {
  test('낙찰 값 가운데는 부호와 %p를 붙이고 표본이 모자라면 까닭과 함께 비운다', () => {
    expect(aboveFloorText({ kind: 'value', value: pp('0.0360'), count: 1296 })).toEqual({
      kind: 'value',
      text: '+0.036%p'
    });
    expect(tooFewReason(11, '가운데 값')).toBe('공고가 11건이라 가운데 값을 보여 드리지 않아요. 50건부터 보여 드려요.');
    expect(aboveFloorText({ kind: 'too-few', count: 11 })).toEqual({
      kind: 'empty',
      reason: '공고가 11건이라 숫자를 보여 드리지 않아요. 50건부터 보여 드려요.'
    });
  });

  test('답 숫자는 부호를 떼고 위·아래를 단위로 말한다', () => {
    expect(aboveFloorAnswer({ kind: 'value', value: pp('0.0360'), count: 60 })).toEqual({
      number: '0.036',
      unit: '%p 위'
    });
    expect(aboveFloorAnswer({ kind: 'value', value: pp('-0.0204'), count: 60 })).toEqual({
      number: '0.020',
      unit: '%p 아래'
    });
  });

  test('보통 참여는 가운데값의 .0을 떼고 .5는 그대로 둔다', () => {
    expect(participantsText({ kind: 'value', value: '68', count: 60 })).toEqual({
      kind: 'value',
      text: '68곳'
    });
    expect(participantsText({ kind: 'value', value: '7.5', count: 60 })).toEqual({
      kind: 'value',
      text: '7.5곳'
    });
  });

  test('하한미달 비율은 1.0 척도를 정수 %로, 10% 아래만 소수 하나로 낸다', () => {
    expect(ratioToPercent('0.4532')).toBe('45.32');
    expect(ratioToPercent('0.016')).toBe('1.6');
    expect(ratioToPercent('1')).toBe('100');
    expect(figure('0.4532')).toEqual({ kind: 'value', text: '참여 업체 중 45%' });
    expect(figure('0.016')).toEqual({ kind: 'value', text: '참여 업체 중 1.6%' });
  });

  test('지역 라벨을 시도와 시군구로 가르고 시도 전체는 전체로 부른다', () => {
    const gimhae = splitAreaLabel('경남/김해시', '15653');
    expect(areaTitle(gimhae)).toBe('김해시 제한');
    expect(areaFullTitle(gimhae)).toBe('경남 김해시 제한');
    const whole = splitAreaLabel('경남/전체', '15000');
    expect(areaTitle(whole)).toBe('경남 전체');
    expect(areaFullTitle(whole)).toBe('경남 전체');
    expect(areaTitle(splitAreaLabel(null, '15653'))).toBe('지역 15653 제한');
  });
});
