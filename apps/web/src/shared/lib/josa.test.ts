import { describe, expect, test } from 'bun:test';

import { pickJosa, withJosa } from './josa';

const FORMS = ['은/는', '이/가', '을/를', '와/과', '으로/로'] as const;

/** 이름 하나에 다섯 조사를 붙인 결과를 한 줄로 모은다. */
function allForms(name: string): string {
  return FORMS.map((form) => withJosa(name, form)).join(' ');
}

describe('이름 뒤 조사', () => {
  test('받침 없는 업체 이름에는 는·가·를·와·로를 붙인다', () => {
    expect(allForms('청솔푸드')).toBe('청솔푸드는 청솔푸드가 청솔푸드를 청솔푸드와 청솔푸드로');
  });

  test('받침 있는 업체 이름에는 은·이·을·과·으로를 붙인다', () => {
    expect(allForms('가야유통')).toBe('가야유통은 가야유통이 가야유통을 가야유통과 가야유통으로');
  });

  test('ㄹ받침 이름에는 으로가 아니라 로를 붙인다', () => {
    expect(allForms('한마을')).toBe('한마을은 한마을이 한마을을 한마을과 한마을로');
    expect(withJosa('김해시 장유길', '으로/로')).toBe('김해시 장유길로');
  });

  test('학교 이름처럼 긴 이름도 마지막 글자로 고른다', () => {
    expect(withJosa('김해임호고등학교', '이/가')).toBe('김해임호고등학교가');
    expect(withJosa('신어중학교', '을/를')).toBe('신어중학교를');
  });

  test('영문으로 끝나는 이름은 끝 영문의 마지막 글자 이름으로 읽어 고른다', () => {
    expect(withJosa('CJ', '은/는')).toBe('CJ는');
    expect(withJosa('SM', '이/가')).toBe('SM이');
    expect(withJosa('한빛SM', '이/가')).toBe('한빛SM이');
    expect(withJosa('푸드M', '이/가')).toBe('푸드M이');
    expect(withJosa('한빛Farm', '을/를')).toBe('한빛Farm을');
    expect(withJosa('한빛Food', '을/를')).toBe('한빛Food를');
    expect(withJosa('eatbid', '은/는')).toBe('eatbid는');
    expect(withJosa('굿Mall', '으로/로')).toBe('굿Mall로');
  });

  test('끝의 닫는 괄호 묶음은 걷고 그 안 끝 글자로 고른다', () => {
    expect(withJosa('오뚜기축산(합)', '이/가')).toBe('오뚜기축산(합)이');
    expect(withJosa('가야유통(주)', '이/가')).toBe('가야유통(주)가');
    expect(withJosa('한빛식품(CJ)', '은/는')).toBe('한빛식품(CJ)는');
  });

  test('숫자로 끝나는 이름은 숫자를 읽는 소리로 고른다', () => {
    expect(withJosa('푸드3', '은/는')).toBe('푸드3은');
    expect(withJosa('급식센터10', '이/가')).toBe('급식센터10이');
    expect(withJosa('공장1000', '와/과')).toBe('공장1000과');
    expect(withJosa('2공장4', '와/과')).toBe('2공장4와');
    expect(withJosa('제2', '으로/로')).toBe('제2로');
  });

  test('조사만 따로 받아 이름을 굵게 그린 뒤에 이을 수 있다', () => {
    expect(pickJosa('가야유통', '이/가')).toBe('이');
    expect(pickJosa('청솔푸드', '이/가')).toBe('가');
  });
});
