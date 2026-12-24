/**
 * @module 책임: 펼침판의 상태 주인 — 어느 칸이 열려 있는지(주소)와 여닫기 — 와 판 틀을 소유한다. 칸(`BoardTile`)만 `useBoard`로 이 상태를 읽으므로
 * 화면과 칸 내용은 열림을 props로 주고받지 않는다. 배치 조각은 `board-layout`, 칸은 `board-tile`이 맡는다(#1236).
 *
 * 판이 서는 데 필요한 것은 앱 뿌리의 `NuqsAdapter`(주소 값)와, 정적으로 미리 그리는 화면이면 판을 감싼 `Suspense`(검색 값을 읽으므로)다. 자리와 크기를
 * 옮기는 움직임 묶음은 판이 스스로 싣는다.
 */
'use client';

import './expand-board.css';
import { createContext, use, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';

import { MotionProvider } from '@/shared/ui/motion';

import { useBoardDismiss } from './use-board-dismiss';
import { useOpenTile } from './use-open-tile';

interface BoardState {
  /** 열린 칸 id다. 바탕 칸이 없는 판에서는 이 판에 없는 id일 수 있다 — 그때는 아무 칸도 자기 id와 맞지 않아 판이 닫힌 모습으로 선다. */
  readonly openId: string | null;
  /** 다른 칸이 열리지 않은 동안 펼쳐져 있는 칸이다. 없는 판은 모두 닫힌 모습으로 선다. */
  readonly baseId: string | null;
  readonly open: (tileId: string) => void;
  readonly close: () => void;
}

const BoardContext = createContext<BoardState | null>(null);

export function useBoard(): BoardState {
  const board = use(BoardContext);
  if (board === null) throw new Error('BoardTile은 ExpandBoard 안에서만 씁니다.');
  return board;
}

export function ExpandBoard({
  label,
  base,
  children
}: {
  /** 판의 이름이다(`홈`, `공고 상세`). 읽기 도구가 판을 이 이름으로 찾는다. */
  readonly label: string;
  /**
   * 늘 하나는 펼쳐 두는 판의 바탕 칸 id(`id`)와, 그 판에서 펼칠 수 있는 다른 칸의 id(`others`)다(넣을 공고의 목록과 나머지 칸). 주소에 열린 칸이 없으면 이 칸이 펼쳐지고, 다른 칸을 닫으면 이 칸으로 돌아온다. 이 칸에는
   * `✕`가 없다. 옆 칸은 늘 좁은 자리에 서므로 그림과 `+`를 그대로 보인다. 주소에
   * 적힌 이름이 이 판에 없으면 바탕 칸이 펼쳐진다 — 서버의 첫 그림부터 그래야 해서 칸이 그려지기 전에 이름을 받는다.
   */
  readonly base?: { readonly id: string; readonly others: readonly string[] };
  /** `BoardColumn`·`BoardRow`·`BoardCell`로 나눈 배치다. */
  readonly children: ReactNode;
}) {
  const { openId: addressId, open, close } = useOpenTile();
  const baseId = base?.id ?? null;
  const openId =
    base === undefined || (addressId !== null && base.others.includes(addressId))
      ? addressId
      : base.id;
  const frame = useMovedMark(openId);
  useBoardDismiss(openId !== baseId, () => void close());
  const board = useMemo(
    () => ({
      openId,
      baseId,
      // 바탕 칸을 여는 것은 지금 열린 칸을 닫는 것이다. 주소에 따로 적으면 뒤로 가기가 한 번 헛돈다.
      open: (tileId: string) => (tileId === baseId ? void close() : open(tileId)),
      close: () => void close()
    }),
    [openId, baseId, open, close]
  );
  return (
    <BoardContext value={board}>
      <MotionProvider features='layout'>
        <section
          ref={frame}
          aria-label={label}
          data-slot='expand-board'
          data-has-base={baseId === null ? undefined : ''}
        >
          {children}
        </section>
      </MotionProvider>
    </BoardContext>
  );
}

/**
 * 사용자가 여닫은 뒤에만 새로 나타난 내용이 떠오르게 표지(`data-moved`)를 단다. 서버가 그린 첫 그림과 다른 화면에서 돌아온 판은 떠오르지 않고 바로 선다.
 * 떠난 화면은 지워지지 않고 숨으므로(Activity) 숨을 때 불리는 effect 정리에서 뗀다.
 */
function useMovedMark(openId: string | null) {
  const frame = useRef<HTMLElement>(null);
  /** 화면에 보였던 열린 칸이다. `undefined`는 아직 보인 적이 없거나 숨었다 돌아온 때다. */
  const shown = useRef<string | null | undefined>(undefined);
  useLayoutEffect(() => {
    if (shown.current !== undefined && shown.current !== openId)
      frame.current?.setAttribute('data-moved', '');
    shown.current = openId;
  }, [openId]);
  useLayoutEffect(() => {
    const board = frame.current;
    return () => {
      shown.current = undefined;
      board?.removeAttribute('data-moved');
    };
  }, []);
  return frame;
}
