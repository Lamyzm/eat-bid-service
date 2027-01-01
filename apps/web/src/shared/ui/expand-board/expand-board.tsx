/**
 * @module 책임: 펼침판의 상태 주인 — 어느 칸이 열려 있는지(주소)와 여닫기 — 와 판 틀을 소유한다. 칸(`BoardTile`)만 `useBoard`로 이 상태를 읽으므로
 * 화면과 칸 내용은 열림을 props로 주고받지 않는다. 처음 들어온 화면인지도 여기서 알려 준다. 배치 조각은 `board-layout`, 칸은 `board-tile`이 맡는다(#1236).
 *
 * 판이 서는 데 필요한 것은 앱 뿌리의 `NuqsAdapter`(주소 값)와, 정적으로 미리 그리는 화면이면 판을 감싼 `Suspense`(검색 값을 읽으므로)다. 자리와 크기를
 * 옮기는 움직임 묶음은 판이 스스로 싣는다.
 */
'use client';

import './expand-board.css';
import {
  createContext,
  use,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject
} from 'react';

import { isFirstEntry, markEntered } from '@/shared/ui/entry-roll';
import { MotionProvider } from '@/shared/ui/motion';

import { useBoardDismiss } from './use-board-dismiss';
import { useOpenTile, type InnerValues } from './use-open-tile';

interface BoardState {
  /** 열린 칸 id다. 바탕 칸이 없는 판에서는 이 판에 없는 id일 수 있다 — 그때는 아무 칸도 자기 id와 맞지 않아 판이 닫힌 모습으로 선다. */
  readonly openId: string | null;
  /** 화면에 처음 들어와 아직 칸을 여닫지 않았다. 이때 새로 서는 큰 숫자는 굴러 선다. 늦게 받았거나 기간을 바꿔 다시 받은 숫자도 그렇다. */
  readonly isEntering: boolean;
  /** 다른 칸이 열리지 않은 동안 펼쳐져 있는 칸이다. 없는 판은 모두 닫힌 모습으로 선다. */
  readonly baseId: string | null;
  /** @param inner 열린 칸 안에서 함께 고를 것이다(`ExpandBoard inner`). 방문 기록은 한 칸만 쌓인다. */
  readonly open: (tileId: string, inner?: InnerValues) => void;
  readonly close: () => void;
  /** 열린 칸이 안에서 한 단계 더 들어가 있으면, Esc를 누를 때 그 단계만 나오는 일이다. */
  readonly innerStep: RefObject<(() => void) | null>;
}

const BoardContext = createContext<BoardState | null>(null);

export function useBoard(): BoardState {
  const board = use(BoardContext);
  if (board === null) throw new Error('BoardTile은 ExpandBoard 안에서만 씁니다.');
  return board;
}

/** 펼친 내용이 안에서 한 단계 더 들어가 있는 동안(`active`) Esc가 칸을 닫지 않고 `leave`를 부르게 한다. `✕`와 빈 바탕은 그대로 칸을 닫는다. */
export function useInnerStep(active: boolean, leave: () => void): void {
  const { innerStep } = useBoard();
  const onLeave = useEffectEvent(leave);
  useEffect(() => {
    if (!active) return;
    innerStep.current = () => onLeave();
    return () => {
      innerStep.current = null;
    };
  }, [active, innerStep]);
}

/** 칸의 큰 숫자가 처음 보일 때 굴러 설지다. 판 밖에 놓은 칸 조각(뼈대, 부품 미리보기)은 굴리지 않는다. */
export function useIsEntering(): boolean {
  return use(BoardContext)?.isEntering ?? false;
}

export function ExpandBoard({
  label,
  base,
  inner,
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
  /** 열린 칸 안에서만 뜻이 있는 주소 값의 이름이다(사업장별 표에서 고른 사업장). 칸을 바꾸거나 닫으면 함께 지운다. */
  readonly inner?: readonly string[];
  /** `BoardColumn`·`BoardRow`·`BoardCell`로 나눈 배치다. */
  readonly children: ReactNode;
}) {
  const { openId: addressId, open, close } = useOpenTile(inner);
  const baseId = base?.id ?? null;
  const openId =
    base === undefined || (addressId !== null && base.others.includes(addressId))
      ? addressId
      : base.id;
  const frame = useMovedMark(openId);
  const isEntering = useEntry(label, openId);
  const innerStep = useRef<(() => void) | null>(null);
  useBoardDismiss(openId !== baseId, {
    onEscape: () => (innerStep.current === null ? void close() : innerStep.current()),
    onGround: () => void close()
  });
  const board = useMemo(
    () => ({
      openId,
      baseId,
      isEntering,
      // 바탕 칸을 여는 것은 지금 열린 칸을 닫는 것이다. 주소에 따로 적으면 뒤로 가기가 한 번 헛돈다.
      open: (tileId: string, chosen?: InnerValues) =>
        tileId === baseId ? void close() : open(tileId, chosen),
      close: () => void close(),
      innerStep
    }),
    [openId, baseId, isEntering, open, close]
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

/** 처음 들어온 때부터 칸을 처음 여닫기 전까지만 참이다. 닫은 칸의 기본 모습은 새로 붙지만 값은 그대로라 다시 굴리지 않는다. */
function useEntry(label: string, openId: string | null): boolean {
  const [entry, setEntry] = useState(() => ({ openId, isEntering: isFirstEntry(label) }));
  if (entry.isEntering && entry.openId !== openId) setEntry({ openId, isEntering: false });
  useEffect(() => markEntered(label), [label]);
  return entry.isEntering;
}

/**
 * 사용자가 여닫은 뒤에만 새로 나타난 내용이 떠오르게 표지(`data-moved`)를 단다. 서버가 그린 첫 그림과 다른 화면에서 돌아온 판은 떠오르지 않고 바로 선다.
 * 떠난 화면은 지워지지 않고 숨으므로(Activity) 숨을 때 불리는 effect 정리에서 뗀다. 숨었던 화면이 다시 보이면 막대와 시계 고리가 자라는 CSS 애니메이션이
 * 처음부터 다시 돈다. 바뀐 것이 없으므로 그려지기 전에 다 자란 모습으로 세운다.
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
  const hasLeft = useRef(false);
  useLayoutEffect(() => {
    const board = frame.current;
    if (hasLeft.current) finishEntry(board);
    return () => {
      shown.current = undefined;
      // 개발 모드(StrictMode)는 붙자마자 정리와 effect를 한 번 더 부른다. 그것을 떠난 것으로 세면 첫 움직임이 사라진다.
      queueMicrotask(() => (hasLeft.current = true));
      board?.removeAttribute('data-moved');
    };
  }, []);
  return frame;
}

/** 끝이 없는 애니메이션(받는 동안의 뼈대)은 그대로 돈다. */
function finishEntry(board: HTMLElement | null) {
  for (const it of board?.getAnimations({ subtree: true }) ?? []) {
    if (Number.isFinite(Number(it.effect?.getComputedTiming().endTime))) it.finish();
  }
}
