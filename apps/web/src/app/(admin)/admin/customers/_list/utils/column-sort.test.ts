import { describe, expect, test } from 'bun:test';

import { sortingOf, sortOfSorting } from './column-sort';

describe('고객 표 머리글 정렬과 주소', () => {
  test('주소의 정렬은 같은 이름의 열을 오름차순으로 표시한다', () => {
    expect(sortingOf('number')).toEqual([{ id: 'number', desc: false }]);
    expect(sortingOf('name')).toEqual([{ id: 'name', desc: false }]);
    expect(sortingOf('ends')).toEqual([{ id: 'ends', desc: false }]);
  });

  test('가입 최근 순은 맞는 열이 없어 어느 머리글도 정렬로 표시하지 않는다', () => {
    expect(sortingOf('joined')).toEqual([]);
  });

  test('누른 머리글은 방향과 상관없이 그 열의 정렬이 된다', () => {
    expect(sortOfSorting([{ id: 'name', desc: false }])).toBe('name');
    // 서버 정렬은 방향이 하나다. 같은 머리글을 다시 눌러 내림차순이 와도 같은 정렬에 머문다.
    expect(sortOfSorting([{ id: 'ends', desc: true }])).toBe('ends');
  });

  test('정렬이 풀리거나 정렬할 수 없는 열이면 주소를 바꾸지 않는다', () => {
    expect(sortOfSorting([])).toBeNull();
    expect(sortOfSorting([{ id: 'login', desc: false }])).toBeNull();
  });
});
