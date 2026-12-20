import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, render } from '@testing-library/react';

import { m, MotionProvider } from './motion';

afterEach(cleanup);

describe('움직임 입구(motion)', () => {
  test('provider 안의 m 부품은 첫 그림부터 내용을 그린다', () => {
    const screen = render(
      <MotionProvider>
        <m.div initial={false} animate={{ opacity: 1 }}>
          오늘 내 개찰
        </m.div>
      </MotionProvider>
    );
    expect(screen.getByText('오늘 내 개찰')).toBeDefined();
  });

  test('layout 묶음을 고른 provider도 같은 m 부품을 그린다', () => {
    const screen = render(
      <MotionProvider features='layout'>
        <m.ul layout>
          <m.li layout>새로 올라온 공고</m.li>
        </m.ul>
      </MotionProvider>
    );
    expect(screen.getByText('새로 올라온 공고')).toBeDefined();
  });
});
