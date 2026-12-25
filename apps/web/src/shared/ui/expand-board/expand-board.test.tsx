import { afterEach, describe, expect, mock, test } from 'bun:test';
import { act, render, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import type { ReactElement, ReactNode } from 'react';
import { renderToString } from 'react-dom/server';

import { BoardCell, BoardColumn, BoardRow, BoardScreen } from './board-layout';
import { TileActions, TileCaption, TileNumber } from './tile-face';
import { TileFull, TileSheet, TileSide } from './tile-full';

/** 실패한 칸의 `다시 시도`가 Next 라우터를 부른다. `mock.module`은 되돌려지지 않아 다른 시험(section-boundary)과 같은 꼴의 대역을 쓴다. */
const real = await import('next/navigation');
mock.module('next/navigation', () => ({
  ...real,
  useRouter: () => ({ refresh: () => undefined }),
  usePathname: () => window.location.pathname
}));

const { BoardTile } = await import('./board-tile');
const { ExpandBoard } = await import('./expand-board');

function Page({
  address,
  broken,
  startFull,
  onAction,
  base
}: {
  readonly address: string;
  readonly base?: string;
  readonly broken?: ReactNode;
  readonly startFull?: ReactElement | null;
  readonly onAction?: () => void;
}) {
  return (
    <NuqsTestingAdapter searchParams={address} hasMemory>
      <BoardScreen>
        <ExpandBoard
          label='시험 판'
          {...(base === undefined ? {} : { base: { id: base, others: ['map'] } })}
        >
          <BoardColumn share={1}>
            <BoardRow share={1}>
              <BoardCell
                share={1}
                tile={
                  <BoardTile
                    id='won'
                    title='이번 달 낙찰'
                    fullTitle='날짜별 내 결과'
                    tone='grey'
                    full={
                      <TileFull>
                        <TileSide>왼쪽 설명</TileSide>
                        <TileSheet title='11월 17일'>공고 목록</TileSheet>
                      </TileFull>
                    }
                  >
                    <TileNumber unit='건'>4</TileNumber>
                    <TileCaption>개찰 42건 중</TileCaption>
                  </BoardTile>
                }
              />
              <BoardCell
                share={1}
                tile={
                  <BoardTile id='map' title='오늘 전국 개찰' tone='sky' full={<p>지역 목록</p>}>
                    {broken ?? <TileNumber unit='건'>85</TileNumber>}
                    <TileActions>
                      <button type='button' onClick={onAction}>
                        넣을 공고 보기
                      </button>
                    </TileActions>
                  </BoardTile>
                }
              />
              <BoardCell
                share={1}
                tile={
                  <BoardTile id='start' title='내 사업장' tone='blue' full={startFull}>
                    <TileActions layout='form'>
                      <input aria-label='사업자번호' />
                    </TileActions>
                  </BoardTile>
                }
              />
            </BoardRow>
          </BoardColumn>
        </ExpandBoard>
      </BoardScreen>
    </NuqsTestingAdapter>
  );
}

/** 움직임 기능은 늦게 실린다(LazyMotion). 다 실린 뒤의 화면을 본다. */
const show = (page: ReactNode) => act(async () => render(page));
/** 닫기는 화면 상태가 아니라 브라우저 주소를 읽는다(`tile-history`). 시험 어댑터는 주소를 바꾸지 않으므로 같은 값을 적어 둔다. */
const showAt = async (address: string, page: ReactNode) => {
  window.history.replaceState(null, '', address);
  await show(page);
};
const screen = () => within(document.body);
const tile = (name: string) => screen().getByRole('region', { name });
const toggle = (name: string) => screen().getByRole('button', { name });

function Broken(): never {
  throw new Error('칸 내용 실패');
}

afterEach(() => window.history.replaceState(null, '', '/'));

describe('펼침판', () => {
  test('닫힌 판은 칸마다 이름과 접힘 상태를 말하고 기본 내용만 보인다', async () => {
    await show(<Page address='' />);
    expect(toggle('이번 달 낙찰').getAttribute('aria-expanded')).toBe('false');
    expect(toggle('오늘 전국 개찰').getAttribute('aria-expanded')).toBe('false');
    expect(within(tile('이번 달 낙찰')).getByText('개찰 42건 중')).toBeTruthy();
    expect(screen().queryByText('공고 목록')).toBeNull();
  });

  test('주소에 적힌 칸 하나만 펼쳐지고, 단추 이름은 그대로이며 펼친 자료가 그 단추에 이어진다', async () => {
    await show(<Page address='?open=won' />);
    const button = toggle('이번 달 낙찰');
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(toggle('오늘 전국 개찰').getAttribute('aria-expanded')).toBe('false');
    expect(screen().getByRole('heading', { name: '날짜별 내 결과' })).toBeTruthy();
    const content = document.getElementById(button.getAttribute('aria-controls') ?? '');
    expect(content?.textContent).toContain('공고 목록');
    expect(screen().queryByText('개찰 42건 중')).toBeNull();
  });

  test('서버가 그린 첫 HTML부터 주소의 칸이 펼쳐져 있다', () => {
    const html = renderToString(<Page address='?open=won' />);
    expect(html).toContain('공고 목록');
    expect(html).not.toContain('개찰 42건 중');
    expect(html.match(/data-expanded="true"/gu)).toHaveLength(1);
  });

  test('이 판에 없는 칸 이름이면 닫힌 판이 선다', async () => {
    await show(<Page address='?open=nope' />);
    expect(document.querySelector('[data-expanded]')).toBeNull();
    expect(screen().getByText('개찰 42건 중')).toBeTruthy();
  });

  test('펼친 내용이 없는 칸은 누름 단추가 없고, 그 이름이 주소에 있어도 닫힌 판이 선다', async () => {
    await show(<Page address='?open=start' />);
    expect(within(tile('내 사업장')).queryByRole('button')).toBeNull();
    expect(within(tile('내 사업장')).getByRole('textbox', { name: '사업자번호' })).toBeTruthy();
    expect(document.querySelector('[data-expanded]')).toBeNull();
    expect(screen().getByText('개찰 42건 중')).toBeTruthy();
  });

  test('펼친 내용을 조건에 따라 null로 주는 칸도 펼치지 않는 칸이다', async () => {
    await show(<Page address='?open=start' startFull={null} />);
    expect(within(tile('내 사업장')).queryByRole('button')).toBeNull();
    expect(document.querySelector('[data-expanded]')).toBeNull();
  });

  test('칸 안의 단추는 Tab으로 닿고, 누르거나 Enter를 쳐도 칸이 펼쳐지지 않는다', async () => {
    const pressed: string[] = [];
    await show(<Page address='' onAction={() => pressed.push('실행')} />);
    const action = screen().getByRole('button', { name: '넣을 공고 보기' });
    toggle('오늘 전국 개찰').focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(action);
    await userEvent.keyboard('{Enter}');
    await userEvent.click(action);
    expect(pressed).toEqual(['실행', '실행']);
    expect(toggle('오늘 전국 개찰').getAttribute('aria-expanded')).toBe('false');
  });

  test('한 칸의 내용이 실패해도 그 칸만 다시 시도를 보이고 다른 칸은 그대로다', async () => {
    // React가 잡은 오류를 콘솔에도 적는다. 시험이 일부러 낸 오류라 이 시험에서만 막는다.
    const original = console.error;
    console.error = () => undefined;
    try {
      await show(<Page address='' broken={<Broken />} />);
    } finally {
      console.error = original;
    }
    expect(within(tile('오늘 전국 개찰')).getByRole('button', { name: '다시 시도' })).toBeTruthy();
    expect(toggle('오늘 전국 개찰').getAttribute('aria-expanded')).toBe('false');
    expect(within(tile('이번 달 낙찰')).getByText('개찰 42건 중')).toBeTruthy();
  });

  test('바탕 칸이 있는 판은 주소에 열린 칸이 없어도 그 칸이 펼쳐져 있고, 그 칸에는 닫기 단추가 없다', async () => {
    await show(<Page address='' base='won' />);
    expect(tile('이번 달 낙찰').hasAttribute('data-expanded')).toBe(true);
    expect(screen().getByText('공고 목록')).toBeTruthy();
    expect(screen().queryByRole('button', { name: '이번 달 낙찰' })).toBeNull();
    expect(toggle('오늘 전국 개찰').getAttribute('aria-expanded')).toBe('false');
  });

  test('바탕 칸이 있는 판에서 다른 칸을 열었다 닫으면 바탕 칸이 다시 펼쳐진다', async () => {
    await showAt('?open=map', <Page address='?open=map' base='won' />);
    expect(screen().getByText('지역 목록')).toBeTruthy();
    expect(screen().queryByText('공고 목록')).toBeNull();
    await userEvent.click(toggle('오늘 전국 개찰'));
    expect(await screen().findByText('공고 목록')).toBeTruthy();
    expect(tile('오늘 전국 개찰').hasAttribute('data-expanded')).toBe(false);
  });

  test('바탕 칸이 있는 판은 주소의 칸 이름이 이 판에 없으면 서버의 첫 그림부터 바탕 칸을 펼친다', () => {
    for (const name of ['nope', 'start', 'won']) {
      const html = renderToString(<Page address={`?open=${name}`} base='won' />);
      expect(html).toContain('공고 목록');
      expect(html.match(/data-expanded="true"/gu)).toHaveLength(1);
    }
  });

  test('다른 칸을 닫으면 바탕 칸이 다시 펼쳐지고 초점은 방금 닫은 칸의 단추에 남는다', async () => {
    await showAt('?open=map', <Page address='?open=map' base='won' />);
    toggle('오늘 전국 개찰').focus();
    await userEvent.keyboard('{Enter}');
    expect(await screen().findByText('공고 목록')).toBeTruthy();
    expect(document.activeElement).toBe(toggle('오늘 전국 개찰'));
  });

  test('바탕 칸이 펼쳐진 채 Esc를 눌러도 판과 주소는 그대로다', async () => {
    await showAt('?item=x', <Page address='?item=x' base='won' />);
    const before = window.history.length;
    await userEvent.keyboard('{Escape}');
    expect(screen().getByText('공고 목록')).toBeTruthy();
    expect([window.location.search, window.history.length]).toEqual(['?item=x', before]);
  });

  test('다른 칸이 열린 동안 비켜난 바탕 칸을 누르면 바탕 칸으로 돌아온다', async () => {
    await showAt('?open=map', <Page address='?open=map' base='won' />);
    await userEvent.click(toggle('이번 달 낙찰'));
    expect(await screen().findByText('공고 목록')).toBeTruthy();
  });
});
