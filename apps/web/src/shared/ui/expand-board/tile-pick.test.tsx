import { afterEach, describe, expect, mock, test } from 'bun:test';
import { act, render, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';

import { BoardCell, BoardColumn, BoardRow, BoardScreen } from './board-layout';
import { TilePick } from './tile-pick';
import { useTilePick } from './use-tile-pick';

/** `mock.module`은 되돌려지지 않아 다른 시험(expand-board)과 같은 꼴의 대역을 쓴다. */
const real = await import('next/navigation');
mock.module('next/navigation', () => ({
  ...real,
  useRouter: () => ({ refresh: () => undefined }),
  usePathname: () => window.location.pathname
}));

const { BoardTile } = await import('./board-tile');
const { ExpandBoard } = await import('./expand-board');

const MONTHS = ['1월', '2월'];

function MonthTile() {
  const { picked, pick } = useTilePick('trend');
  return (
    <BoardTile
      id='trend'
      title='월별 낙찰'
      tone='grey'
      full={<p>{picked === null ? '고른 달 없음' : `${picked} 고름`}</p>}
    >
      {MONTHS.map((month) => (
        <div key={month} data-testid={month}>
          <TilePick onPick={() => pick(month)} />
        </div>
      ))}
    </BoardTile>
  );
}

const show = () =>
  act(async () =>
    render(
      <NuqsTestingAdapter hasMemory>
        <BoardScreen>
          <ExpandBoard label='시험 판'>
            <BoardColumn share={1}>
              <BoardRow share={1}>
                <BoardCell share={1} tile={<MonthTile />} />
              </BoardRow>
            </BoardColumn>
          </ExpandBoard>
        </BoardScreen>
      </NuqsTestingAdapter>
    )
  );
const screen = () => within(document.body);
const toggle = () => screen().getByRole('button', { name: '월별 낙찰' });
const spot = (month: string) => {
  const found = screen().getByTestId(month).querySelector('button');
  if (found === null) throw new Error(`누를 자리가 없다: ${month}`);
  return found;
};

afterEach(() => window.history.replaceState(null, '', '/'));

describe('접은 칸 안에서 하나를 골라 여는 자리', () => {
  test('누른 달이 골라진 채 칸이 열리고, 초점은 칸의 누름 단추에 있다', async () => {
    await show();
    await userEvent.click(spot('2월'));
    expect(await screen().findByText('2월 고름')).toBeTruthy();
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(toggle());
  });

  test('그림의 빈 자리를 누르면 아무것도 고르지 않고 연다', async () => {
    await show();
    await userEvent.click(toggle());
    expect(await screen().findByText('고른 달 없음')).toBeTruthy();
  });

  test('닫으면 앞에 고른 것을 잊어, 다시 열 때 남아 있지 않다', async () => {
    await show();
    await userEvent.click(spot('1월'));
    // 닫기는 브라우저 주소를 읽는다(`tile-history`). 시험 어댑터는 주소를 바꾸지 않으므로 같은 값을 적어 둔다.
    window.history.replaceState(null, '', '?open=trend');
    await userEvent.click(toggle());
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    await userEvent.click(toggle());
    expect(await screen().findByText('고른 달 없음')).toBeTruthy();
  });

  test('Tab과 읽기 도구에는 칸의 누름 단추 하나만 나온다', async () => {
    await show();
    expect(screen().getAllByRole('button')).toEqual([toggle()]);
    expect(spot('1월').tabIndex).toBe(-1);
  });
});
