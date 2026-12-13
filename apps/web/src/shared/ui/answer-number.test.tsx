import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, render } from '@testing-library/react';

import { AnswerNumber } from './answer-number';

afterEach(cleanup);

describe('답 숫자(answer-number)', () => {
  test('답 숫자는 32 숫자와 17 단위이고 eatbid 값은 파랑이다', () => {
    const screen = render(
      <AnswerNumber value={{ kind: 'value', number: '90.111', unit: '%', tone: 'eatbid' }} />
    );
    const number = screen.getByText('90.111');
    expect(number.className).toContain('text-value');
    expect(screen.getByText('%').className).toContain('text-heading');
    expect(number.parentElement?.className).toContain('text-brand-strong');
  });

  test('둘째 큰 숫자는 24다', () => {
    const screen = render(
      <AnswerNumber size='second' value={{ kind: 'value', number: '12', unit: '건' }} />
    );
    expect(screen.getByText('12').className).toContain('text-title');
  });

  test('숫자를 낼 수 없으면 –와 까닭 한 줄을 보인다', () => {
    const screen = render(
      <AnswerNumber value={{ kind: 'empty', reason: '지난 공고가 5건보다 적어요' }} />
    );
    expect(screen.getByText('–')).toBeTruthy();
    expect(screen.getByText('지난 공고가 5건보다 적어요').className).toContain('text-ink-3');
  });
});
