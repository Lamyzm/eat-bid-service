/**
 * @module 책임: 펼침판의 상태 주인 — 어느 칸이 열려 있는지(주소)와 여닫기 — 와 판 틀을 소유한다. 칸(`BoardTile`)만 `useBoard`로 이 상태를 읽으므로
 * 화면과 칸 내용은 열림을 props로 주고받지 않는다. 배치 조각은 `board-layout`, 칸은 `board-tile`이 맡는다(#1236).
 */
'use client';

import './expand-board.css';
import { createContext, use, useMemo, useState, type ReactNode } from 'react';

import { useBoardDismiss } from './use-board-dismiss';
import { useOpenTile } from './use-open-tile';

interface BoardState {
  /** 주소에 적힌 열린 칸 id다. 이 판에 없는 id일 수 있다 — 그때는 아무 칸도 자기 id와 맞지 않아 판이 닫힌 모습으로 선다. */
  readonly openId: string | null;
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
  children
}: {
  /** 판의 이름이다(`홈`, `공고 상세`). 읽기 도구가 판을 이 이름으로 찾는다. */
  readonly label: string;
  /** `BoardColumn`·`BoardRow`·`BoardCell`로 나눈 배치다. */
  readonly children: ReactNode;
}) {
  const { openId, open, close } = useOpenTile();
  // 첫 그림(서버 HTML, 링크로 열린 칸)에서는 칸 내용이 떠오르지 않는다. 한 번이라도 여닫은 뒤부터 움직인다.
  const [firstOpenId] = useState(openId);
  const [moved, setMoved] = useState(false);
  if (!moved && openId !== firstOpenId) setMoved(true);
  useBoardDismiss(openId !== null, () => void close());
  const board = useMemo(() => ({ openId, open, close: () => void close() }), [openId, open, close]);
  return (
    <BoardContext value={board}>
      <section aria-label={label} data-slot='expand-board' data-moved={moved || undefined}>
        {children}
      </section>
    </BoardContext>
  );
}
