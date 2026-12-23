/**
 * @module 책임: 펼침판이 열린 칸을 주소에 남길 때의 뒤로 가기 규칙 — 닫힌 판에서 열면 한 칸 쌓고, 열린 채 다른 칸을 누르면 그 칸을 바꿔 끼우고,
 * 닫으면 쌓은 칸을 뒤로 가기로 지운다 — 과, 뒤로 가기가 끝나기 전에 또 누른 일을 차례로 세우는 일을 쥔다. React와 주소 라이브러리는 모른다.
 */

interface TileHistoryPorts {
  /** 지금 주소의 열린 칸을 바꾼다. 주소가 실제로 바뀐 뒤 끝난다. */
  readonly write: (tileId: string | null, mode: 'push' | 'replace') => Promise<unknown>;
  /** 뒤로 가기 한 번. 주소가 돌아온 뒤 끝난다. */
  readonly back: () => Promise<void>;
  /** 지금 주소에 적힌 열린 칸이다. 화면 상태가 아니라 주소를 읽는다 — 뒤로 가기 직후에는 화면이 아직 옛 값을 쥐고 있다. */
  readonly current: () => string | null;
}

/**
 * 쌓은 칸을 두고 주소만 비우면 닫은 뒤 뒤로 가기가 헛돌아 화면을 떠나려면 두 번 눌러야 한다(`plot/use-chart-expand-history`와 같은 규칙). 링크로
 * 바로 열린 칸은 쌓은 적이 없어 주소만 비운다 — 뒤로 가기를 쓰면 앞 화면으로 나가 버린다.
 */
export function createTileHistory({ write, back, current }: TileHistoryPorts) {
  let stacked = false;
  let written: Promise<unknown> = Promise.resolve();
  let leaving: Promise<void> | null = null;

  const leave = async () => {
    // 방금 연 칸의 주소가 아직 쓰이지 않았으면 기다린다. 먼저 뒤로 가면 화면을 떠난다.
    await written;
    const undo = stacked;
    stacked = false;
    if (undo) await back();
    // 쌓은 칸이 없었거나, 펼친 내용이 주소를 더 쌓아 한 번의 뒤로 가기로 닫히지 않은 경우다.
    if (current() !== null) await write(null, 'replace');
  };

  const open = (tileId: string) => {
    if (leaving !== null) {
      void leaving.then(() => open(tileId));
      return;
    }
    const mode = current() === null && !stacked ? 'push' : 'replace';
    if (mode === 'push') stacked = true;
    written = write(tileId, mode);
  };

  return {
    open,
    close: () => {
      leaving ??= leave().finally(() => {
        leaving = null;
      });
      return leaving;
    },
    /** 뒤로 가기·다른 화면으로 옮김으로 닫혀 쌓은 칸이 이미 사라졌다. 남겨 두면 다음 닫기가 엉뚱한 화면으로 돌아간다. */
    forget: () => {
      if (leaving === null) stacked = false;
    }
  };
}

export type TileHistory = ReturnType<typeof createTileHistory>;
