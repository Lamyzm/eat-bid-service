import { describe, expect, test } from 'bun:test';

import { createTileHistory, isClosedBehind, stepsToClosed } from './tile-history';

const HOST = 'https://eatbid.example';
const HOME = `${HOST}/home`;
const LIST = `${HOST}/list`;
const opened = (tile: string, page = HOME) => `${page}?open=${tile}`;

/** 한 박자 뒤. 타이머 대신 차례로 세어 기계가 바빠도 결과가 같다. */
const later = () => Promise.resolve();
/** 이어진 일이 모두 끝날 만큼 여러 박자를 보낸다. */
const settle = async () => {
  for (let beat = 0; beat < 50; beat += 1) await later();
};

/** 브라우저의 방문 기록 흉내다. 쓰기와 뒤로 가기는 실제처럼 한 박자 늦게 끝난다. */
function fakeBrowser(visited: readonly string[]) {
  const entries = [...visited];
  let index = entries.length - 1;
  const now = () => entries[index] ?? '';
  const board = () =>
    createTileHistory<string>({
      write: async (tileId, mode) => {
        await later();
        const address = new URL(now());
        if (tileId === null) address.searchParams.delete('open');
        else address.searchParams.set('open', tileId);
        if (mode === 'push') {
          entries.splice(index + 1);
          index += 1;
        }
        entries[index] = address.href;
      },
      back: async () => {
        await later();
        index -= 1;
      },
      current: () => new URL(now()).searchParams.get('open'),
      closedBehind: () => isClosedBehind(entries[index - 1], now(), 'open')
    });
  return {
    /** 화면을 새로 그릴 때마다(새로고침, 다시 들어옴) 규칙도 새로 만들어진다. 기록만 남는다. */
    board,
    where: () => ({ index, now: now().replace(HOST, '') }),
    go: (steps: number) => {
      index += steps;
    }
  };
}

describe('펼침판의 뒤로 가기 규칙', () => {
  test('닫힌 판에서 열면 주소를 한 칸 쌓고, 닫으면 그 칸을 지워 처음 자리로 돌아온다', async () => {
    const { board, where } = fakeBrowser([HOME]);
    const history = board();
    history.open('clock');
    await settle();
    expect(where()).toEqual({ index: 1, now: '/home?open=clock' });
    await history.close();
    expect(where()).toEqual({ index: 0, now: '/home' });
  });

  test('열린 채 다른 칸을 누르면 쌓지 않고 바꿔 끼워, 닫을 때 한 번에 닫힌다', async () => {
    const { board, where } = fakeBrowser([HOME]);
    const history = board();
    history.open('clock');
    await settle();
    history.open('map');
    await settle();
    expect(where()).toEqual({ index: 1, now: '/home?open=map' });
    await history.close();
    expect(where()).toEqual({ index: 0, now: '/home' });
  });

  test('쉬지 않고 두 칸을 눌러도 한 칸만 쌓인다', async () => {
    const { board, where } = fakeBrowser([HOME]);
    const history = board();
    history.open('clock');
    history.open('map');
    await settle();
    expect(where()).toEqual({ index: 1, now: '/home?open=map' });
  });

  test('링크로 바로 열린 칸을 닫으면 앞 화면으로 나가지 않고 주소만 비운다', async () => {
    const { board, where } = fakeBrowser([LIST, opened('clock')]);
    await board().close();
    expect(where()).toEqual({ index: 1, now: '/home' });
  });

  test('새로고침하거나 다른 화면에 다녀온 뒤에 닫아도 같은 주소가 두 번 남지 않는다', async () => {
    const { board, where, go } = fakeBrowser([LIST, HOME]);
    board().open('clock');
    await settle();
    const afterReload = board();
    await afterReload.close();
    expect(where()).toEqual({ index: 1, now: '/home' });

    go(1);
    expect(where()).toEqual({ index: 2, now: '/home?open=clock' });
    await afterReload.close();
    expect(where()).toEqual({ index: 1, now: '/home' });
  });

  test('펼친 안에서 다른 검색 값을 바꿨으면 고른 값을 두고 칸만 닫는다', async () => {
    const { board, where } = fakeBrowser([HOME, `${HOME}?open=map&region=48`]);
    await board().close();
    expect(where()).toEqual({ index: 1, now: '/home?region=48' });
  });

  test('주소가 쓰이기 전에 바로 닫아도 화면을 떠나지 않는다', async () => {
    const { board, where } = fakeBrowser([LIST, HOME]);
    const history = board();
    history.open('clock');
    await history.close();
    expect(where()).toEqual({ index: 1, now: '/home' });
  });

  test('닫기를 두 번 눌러도 뒤로 가기는 한 번이다', async () => {
    const { board, where } = fakeBrowser([LIST, HOME]);
    const history = board();
    history.open('clock');
    await settle();
    void history.close();
    await history.close();
    await settle();
    expect(where()).toEqual({ index: 1, now: '/home' });
  });

  test('이미 닫힌 판을 닫으면 아무 일도 없다', async () => {
    const { board, where } = fakeBrowser([HOME, HOME]);
    await board().close();
    expect(where()).toEqual({ index: 1, now: '/home' });
  });

  test('닫히는 중에 다른 칸을 누르면 닫힌 뒤에 그 칸이 열리고, 다시 한 번에 닫힌다', async () => {
    const { board, where } = fakeBrowser([HOME]);
    const history = board();
    history.open('clock');
    await settle();
    void history.close();
    history.open('map');
    await settle();
    expect(where()).toEqual({ index: 1, now: '/home?open=map' });
    await history.close();
    expect(where()).toEqual({ index: 0, now: '/home' });
  });

  test('브라우저 뒤로 가기로 닫은 다음 다시 열면 새로 한 칸을 쌓는다', async () => {
    const { board, where, go } = fakeBrowser([HOME]);
    const history = board();
    history.open('clock');
    await settle();
    go(-1);
    history.open('map');
    await settle();
    expect(where()).toEqual({ index: 1, now: '/home?open=map' });
    await history.close();
    expect(where()).toEqual({ index: 0, now: '/home' });
  });
});

describe('닫힌 판이 몇 칸 뒤인가', () => {
  const KEYS = ['open', 'only'];
  const TABLE = `${HOME}?open=value`;
  const FIRM = `${HOME}?open=value&only=7`;

  test('열린 칸 안에서 한 단계 더 들어갔으면 두 칸 뒤다', () => {
    expect(stepsToClosed([TABLE, HOME, LIST], FIRM, KEYS)).toBe(2);
    expect(stepsToClosed([HOME, LIST], TABLE, KEYS)).toBe(1);
    expect(stepsToClosed([HOME], FIRM, KEYS)).toBe(1);
  });

  test('안으로 들어간 뒤 다른 칸으로 바꿔 끼웠어도 닫힌 판까지 센다', () => {
    expect(stepsToClosed([TABLE, HOME], opened('due'), KEYS)).toBe(2);
  });

  test('닫힌 판에 닿기 전에 다른 화면이나 다른 검색 값이 나오면 0이다', () => {
    expect(stepsToClosed([TABLE, LIST, HOME], FIRM, KEYS)).toBe(0);
    expect(stepsToClosed([TABLE, HOME], `${FIRM}&area=48`, KEYS)).toBe(0);
    expect(stepsToClosed([TABLE, null, HOME], FIRM, KEYS)).toBe(0);
    expect(stepsToClosed([], FIRM, KEYS)).toBe(0);
  });
});

describe('바로 앞 기록이 닫힌 판인가', () => {
  test('검색 값의 차례와 글자 표기가 달라도 같은 화면으로 본다', () => {
    expect(isClosedBehind(`${HOME}?b=2&a=1,3`, `${HOME}?a=1%2C3&open=clock&b=2`, 'open')).toBe(
      true
    );
  });

  test('앞 기록이 없거나 다른 화면이거나 다른 칸이 열려 있으면 아니다', () => {
    const now = opened('clock');
    for (const behind of [undefined, null, LIST, opened('map'), `${HOME}?region=48`])
      expect(isClosedBehind(behind, now, 'open')).toBe(false);
  });
});
