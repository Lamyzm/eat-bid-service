import { describe, expect, test } from 'bun:test';

import { onLatest, putBack } from './reorder';

describe('고친 차례를 지금 목록에 맞추기', () => {
  test('그사이 빠진 업체는 빼고 새로 담긴 업체는 뒤에 붙인다', () => {
    expect(onLatest(['3', '1', '2'], ['1', '3', '4'])).toEqual(['3', '1', '4']);
  });

  test('목록이 그대로면 옮긴 차례를 그대로 쓴다', () => {
    expect(onLatest(['2', '1'], ['1', '2'])).toEqual(['2', '1']);
  });
});

describe('다시 담은 업체의 자리', () => {
  test('빼기 전 바로 앞에 있던 업체 뒤에 선다', () => {
    expect(putBack('2', ['1', '2', '3'], ['1', '3', '2'])).toEqual(['1', '2', '3']);
  });

  test('그사이 다른 담당자가 바꾼 차례와 담은 업체는 그대로 둔다', () => {
    expect(putBack('2', ['1', '2', '3'], ['4', '3', '1', '2'])).toEqual(['4', '3', '1', '2']);
    expect(putBack('3', ['1', '2', '3'], ['1', '4', '3'])).toEqual(['1', '3', '4']);
  });

  test('앞에 있던 업체가 모두 빠졌거나 처음부터 맨 앞이었으면 맨 앞에 선다', () => {
    expect(putBack('1', ['1', '2'], ['2', '1'])).toEqual(['1', '2']);
    expect(putBack('3', ['1', '2', '3'], ['4', '3'])).toEqual(['3', '4']);
  });
});
