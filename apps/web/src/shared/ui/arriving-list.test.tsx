import { afterEach, beforeEach, expect, test } from 'bun:test';
import { cleanup, render } from '@testing-library/react';

import { ArrivingList } from './arriving-list';

const ITEM = 100;
const BORDER = 8;

const moves: string[] = [];
const original = {
  animate: Element.prototype.animate,
  box: Element.prototype.getBoundingClientRect,
  border: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientTop')
};

/** 항목마다 높이가 100이고, 맨 위가 아닌 항목은 위 테두리 8이 더 있는 목록을 흉내 낸다. */
const placeOf = (element: Element) => [...(element.parentElement?.children ?? [])].indexOf(element);

beforeEach(() => {
  moves.length = 0;
  Element.prototype.animate = function animate(frames) {
    const { translate } = frames as { translate?: string[] };
    moves.push(translate === undefined ? '서서히 선다' : translate.join(' → '));
    return {} as Animation;
  };
  Element.prototype.getBoundingClientRect = function box() {
    if (this.tagName === 'DIV') return new DOMRect(0, 0, ITEM, 0);
    const place = placeOf(this);
    return new DOMRect(0, place === 0 ? 0 : place * ITEM + (place - 1) * BORDER, ITEM, ITEM);
  };
  Object.defineProperty(HTMLElement.prototype, 'clientTop', {
    configurable: true,
    get(this: HTMLElement) {
      return placeOf(this) === 0 ? 0 : BORDER;
    }
  });
});
afterEach(() => {
  cleanup();
  Element.prototype.animate = original.animate;
  Element.prototype.getBoundingClientRect = original.box;
  if (original.border) Object.defineProperty(HTMLElement.prototype, 'clientTop', original.border);
});

const list = (...names: readonly string[]) => (
  <ArrivingList>
    {names.map((name) => (
      <p key={name}>{name}</p>
    ))}
  </ArrivingList>
);

test('처음 그린 목록은 움직이지 않고, 새것이 위에 붙으면 밀려난 만큼 위에서 내려온다', () => {
  const { rerender } = render(list('가', '나'));
  expect(moves).toEqual([]);
  rerender(list('다', '가', '나'));
  expect(moves).toEqual(['0 -108px → 0 0']);
});

test('새것 여럿이 한꺼번에 붙어도 한 번만 움직인다', () => {
  const { rerender } = render(list('가'));
  rerender(list('라', '다', '나', '가'));
  expect(moves).toEqual(['0 -324px → 0 0']);
});

test('맨 아래에 이어 붙거나 맨 위의 것이 빠지면 움직이지 않는다', () => {
  const { rerender } = render(list('가', '나'));
  rerender(list('가', '나', '다'));
  rerender(list('나', '다'));
  expect(moves).toEqual([]);
});

test('보던 것이 하나도 남지 않으면 새 목록이 서서히 선다', () => {
  const { rerender } = render(list('가', '나'));
  rerender(list('다', '라'));
  expect(moves).toEqual(['서서히 선다']);
});
