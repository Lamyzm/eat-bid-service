import { describe, expect, test } from 'bun:test';

import { createTileHistory } from './tile-history';

const later = () => new Promise<void>((resolve) => setTimeout(resolve, 1));

/** 브라우저 주소 칸 흉내다. 쓰기와 뒤로 가기는 실제처럼 한 박자 늦게 끝난다. */
function fakeBrowser(start: readonly (string | null)[]) {
  const entries = [...start];
  let index = entries.length - 1;
  const history = createTileHistory({
    write: async (tileId, mode) => {
      await later();
      if (mode === 'push') {
        entries.splice(index + 1);
        index += 1;
      }
      entries[index] = tileId;
    },
    back: async () => {
      await later();
      index -= 1;
    },
    current: () => entries[index] ?? null
  });
  return {
    history,
    settle: () => new Promise<void>((resolve) => setTimeout(resolve, 30)),
    where: () => ({ index, now: entries[index] ?? null }),
    pressBack: () => {
      index -= 1;
      history.forget();
    }
  };
}

describe('펼침판의 뒤로 가기 규칙', () => {
  test('닫힌 판에서 열면 주소를 한 칸 쌓고, 닫으면 그 칸을 지워 처음 자리로 돌아온다', async () => {
    const { history, settle, where } = fakeBrowser([null]);
    history.open('clock');
    await settle();
    expect(where()).toEqual({ index: 1, now: 'clock' });
    await history.close();
    expect(where()).toEqual({ index: 0, now: null });
  });

  test('열린 채 다른 칸을 누르면 쌓지 않고 바꿔 끼워, 닫을 때 한 번에 닫힌다', async () => {
    const { history, settle, where } = fakeBrowser([null]);
    history.open('clock');
    await settle();
    history.open('map');
    await settle();
    expect(where()).toEqual({ index: 1, now: 'map' });
    await history.close();
    expect(where()).toEqual({ index: 0, now: null });
  });

  test('링크로 바로 열린 칸을 닫으면 앞 화면으로 나가지 않고 주소만 비운다', async () => {
    const { history, where } = fakeBrowser(['clock']);
    await history.close();
    expect(where()).toEqual({ index: 0, now: null });
  });

  test('주소가 쓰이기 전에 바로 닫아도 화면을 떠나지 않는다', async () => {
    const { history, where } = fakeBrowser([null]);
    history.open('clock');
    await history.close();
    expect(where()).toEqual({ index: 0, now: null });
  });

  test('닫기를 두 번 눌러도 뒤로 가기는 한 번이다', async () => {
    const { history, settle, where } = fakeBrowser([null]);
    history.open('clock');
    await settle();
    void history.close();
    await history.close();
    await settle();
    expect(where()).toEqual({ index: 0, now: null });
  });

  test('닫히는 중에 다른 칸을 누르면 닫힌 뒤에 그 칸이 열리고, 다시 한 번에 닫힌다', async () => {
    const { history, settle, where } = fakeBrowser([null]);
    history.open('clock');
    await settle();
    void history.close();
    history.open('map');
    await settle();
    expect(where()).toEqual({ index: 1, now: 'map' });
    await history.close();
    expect(where()).toEqual({ index: 0, now: null });
  });

  test('브라우저 뒤로 가기로 닫은 다음 다시 열면 새로 한 칸을 쌓는다', async () => {
    const { history, settle, where, pressBack } = fakeBrowser([null]);
    history.open('clock');
    await settle();
    pressBack();
    history.open('map');
    await settle();
    expect(where()).toEqual({ index: 1, now: 'map' });
    await history.close();
    expect(where()).toEqual({ index: 0, now: null });
  });
});
