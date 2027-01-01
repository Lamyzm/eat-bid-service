/**
 * @module 책임: 펼침판이 열린 칸을 주소에 남길 때의 뒤로 가기 규칙 — 닫힌 판에서 열면 한 칸 쌓고, 열린 채 다른 칸을 누르면 그 칸을 바꿔 끼우고,
 * 닫으면 쌓은 칸을 뒤로 가기로 지운다 — 과, 뒤로 가기가 끝나기 전에 또 누른 일을 차례로 세우는 일을 쥔다. React와 주소 라이브러리는 모른다.
 * 펼친 안에서 한 단계 더 들어가 있다가 다른 칸을 누르면 바꿔 끼우는 것은 그 단계뿐이다. 뒤로 가면 앞서 펼쳤던 칸을 지나 닫힌 판에 닿는다.
 */

interface TileHistoryPorts<Tile> {
  /** 지금 주소의 열린 칸을 바꾼다. 주소가 실제로 바뀐 뒤 끝난다. */
  readonly write: (tile: Tile | null, mode: 'push' | 'replace') => Promise<unknown>;
  /** 닫힌 판까지 뒤로 간다. 펼친 안에서 더 쌓은 칸이 있으면 한 번에 여러 칸이다. 주소가 돌아온 뒤 끝난다. */
  readonly back: () => Promise<void>;
  /** 지금 주소에 적힌 열린 칸이다. 화면 상태가 아니라 주소를 읽는다 — 뒤로 가기 직후에는 화면이 아직 옛 값을 쥐고 있다. */
  readonly current: () => string | null;
  /** 뒤로 가면 이 화면의 닫힌 판에 닿는가. 그럴 때만 뒤로 가기가 곧 닫기다. */
  readonly closedBehind: () => boolean;
}

/**
 * 쌓은 칸을 두고 주소만 비우면 닫은 뒤 뒤로 가기가 헛돌아 화면을 떠나려면 두 번 눌러야 한다(`plot/use-chart-expand-history`와 같은 규칙). 링크로
 * 바로 열린 칸은 앞이 다른 화면이라 주소만 비운다 — 뒤로 가기를 쓰면 화면을 떠난다. 쌓았는지를 따로 기억하지 않고 방문 기록에 묻는다. 기억해 두면
 * 새로고침하거나, 다른 화면에 다녀오거나, 앞으로 가기로 다시 연 뒤에 기록과 어긋난다.
 */
export function createTileHistory<Tile>({
  write,
  back,
  current,
  closedBehind
}: TileHistoryPorts<Tile>) {
  let written: Promise<unknown> = Promise.resolve();
  /** 쌓는 중이라 주소에 아직 칸이 없다. 이 사이에 또 누르면 두 칸을 쌓지 않고 바꿔 끼운다. */
  let pushing = false;
  let leaving: Promise<void> | null = null;

  const leave = async () => {
    // 방금 연 칸의 주소가 아직 쓰이지 않았으면 기다린다. 먼저 뒤로 가면 화면을 떠난다.
    await written;
    // 기다리는 사이 브라우저 뒤로 가기로 이미 닫혔으면 할 일이 없다.
    if (current() === null) return;
    if (closedBehind()) await back();
    if (current() !== null) await write(null, 'replace');
  };

  const open = (tile: Tile) => {
    if (leaving !== null) {
      void leaving.then(() => open(tile));
      return;
    }
    const mode = current() === null && !pushing ? 'push' : 'replace';
    if (mode === 'push') pushing = true;
    written = write(tile, mode).finally(() => {
      pushing = false;
    });
  };

  return {
    open,
    close: () => {
      leaving ??= leave().finally(() => {
        leaving = null;
      });
      return leaving;
    }
  };
}

/** 경로와 검색 값만 견준다. 검색 값의 순서와 글자 표기(`,`와 `%2C`)는 주소 라이브러리마다 달라 같은 것으로 본다. */
function screenKey(address: string, without: readonly string[] = []): string {
  const { pathname, searchParams } = new URL(address);
  for (const key of without) searchParams.delete(key);
  searchParams.sort();
  return `${pathname}?${searchParams.toString()}`;
}

/**
 * `behind`가 `now`에서 열린 칸만 뺀 주소인가. 펼친 안에서 다른 검색 값을 바꿨으면 같은 화면이 아니다 — 그때는 주소만 비워 고른 값을 남기고, 뒤로 가기는
 * 고르기 전 화면을 한 번 거친다.
 */
export function isClosedBehind(behind: string | null | undefined, now: string, tileKey: string) {
  return behind != null && screenKey(behind) === screenKey(now, [tileKey]);
}

/**
 * 몇 칸 뒤가 이 화면의 닫힌 판인가. 펼친 안에서 한 단계 더 들어가며 쌓은 칸은 지나친다. 닫힌 판에 닿기 전에 다른 화면이나 다른 검색 값이 나오면 0이다 — 그때는
 * 주소만 비운다.
 * @param behind 앞선 방문 기록이다. 가까운 것부터 선다.
 * @param boardKeys 열린 칸과, 열린 칸 안에서만 뜻이 있는 주소 값의 이름이다.
 */
export function stepsToClosed(
  behind: readonly (string | null)[],
  now: string,
  boardKeys: readonly string[]
): number {
  const closed = screenKey(now, boardKeys);
  for (const [index, address] of behind.entries()) {
    if (address === null || screenKey(address, boardKeys) !== closed) return 0;
    if (screenKey(address) === closed) return index + 1;
  }
  return 0;
}
