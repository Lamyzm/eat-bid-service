import { describe, expect, test } from 'bun:test';

import { replySize, stepSize } from './paper-fit';

const text = (length: number) => '시험 글이에요. '.repeat(100).slice(0, length);
const steps = (count: number, length: number) =>
  Array.from({ length: count }, () => ({ title: '시험 차례', text: text(length) }));
const replies = (count: number, length: number, heard = '시험 말이에요?') =>
  Array.from({ length: count }, () => ({ heard, text: text(length), result: null }));

describe('A4 한 쪽에 들어가는 글자 크기', () => {
  test('짧은 대본은 가장 크게 쓴다', () => {
    expect(stepSize(steps(3, 80))).toBe(6.7);
    expect(replySize(replies(12, 30))).toBe(5.1);
  });

  test('항목 수가 같아도 글이 길면 줄인다', () => {
    expect(stepSize(steps(3, 300))).toBeLessThan(6.7);
    expect(replySize(replies(12, 100))).toBeLessThan(5.1);
  });

  test('답이 짧아도 상대가 하는 말이 여러 줄이면 그만큼 줄인다', () => {
    expect(replySize(replies(12, 10, text(50)))).toBeLessThan(5.1);
  });

  test('직접 바꾼 줄도 줄 수로 센다', () => {
    const broken = [{ title: '시험 차례', text: Array(30).fill('시험').join('\n') }];
    expect(stepSize(broken)).toBeLessThan(6.7);
  });

  test('아무리 길어도 읽을 수 있는 크기보다 줄이지 않는다', () => {
    expect(stepSize(steps(6, 600))).toBe(3.7);
    expect(replySize(replies(24, 600))).toBe(3.5);
  });
});
