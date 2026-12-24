import { afterEach, describe, expect, test } from 'bun:test';

import { cleanup, fireEvent, render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';

import { ColumnBar, RowFill } from './grow-bar';

/** 시험의 DOM(happy-dom)은 `translate` 속성을 모르므로 그린 글자에서 읽는다. */
const translates = (html: string) =>
  [...html.matchAll(/style="translate:([^"]*)"/g)].map((match) => match[1]);

afterEach(cleanup);

describe('자라는 막대(grow-bar)', () => {
  test('가로 막대는 폭을 바꾸지 않고 보이지 않을 만큼 왼쪽으로 민다', () => {
    const at = (share: number) =>
      translates(renderToStaticMarkup(<RowFill share={share} className='bg-tile-mark' />));
    expect(at(0.25)).toEqual(['-75.000%']);
    expect(at(1)).toEqual(['-0.000%']);
  });

  test('세로 막대와 그 위의 글은 같은 만큼 움직이고, 0이어도 바닥에 조금 남는다', () => {
    const html = renderToStaticMarkup(
      <ColumnBar share={0} barClassName='bg-tile-mark'>
        12
      </ColumnBar>
    );
    const place = '0 min(100.000%, 100% - 0.125rem)';
    expect(translates(html)).toEqual([place, place]);
    expect(html).toContain('>12<');
  });

  test('다 자란 막대에는 표지를 달아 다시 자라지 않게 하고, 안에 든 숫자가 다 구른 것은 세지 않는다', () => {
    const { container, getByText } = render(
      <ColumnBar share={0.5} barClassName='bg-tile-mark'>
        <b>12</b>
      </ColumnBar>
    );
    const over = container.querySelector('[data-slot="column-over"]');
    fireEvent.animationEnd(getByText('12'));
    expect(over?.hasAttribute('data-grown')).toBe(false);
    fireEvent.animationEnd(over!);
    expect(over?.hasAttribute('data-grown')).toBe(true);
  });
});
