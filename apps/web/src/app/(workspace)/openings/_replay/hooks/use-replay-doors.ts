/**
 * @module 책임: 다시 보기를 여닫을 때 어느 자리에서 넓어지고 어디로 돌아갈지와, 자판의 초점이 갈 곳을 정한다. 링크로 바로 열면 넓어질 줄이 없어 무대가 바로 서고
 * 초점도 옮기지 않는다. 한 번 닫은 뒤에는 어느 길로 다시 열어도 갈 곳을 잃은 초점을 재생 단추로 옮긴다.
 */
'use client';

import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react';

import type { CurtainPlace } from '@/app/(workspace)/openings/_utils/curtain';

import type { Doors } from './use-replay-picture';

export function useReplayDoors({
  open,
  auctionId,
  onOpen,
  onClosed
}: {
  readonly open: boolean;
  /** 무대에 있는 공고다. 닫는 동안에도 남아 있다. */
  readonly auctionId: string | null;
  readonly onOpen: (auctionId: string) => void;
  readonly onClosed: () => void;
}): {
  /** 그림이나 표가 제 줄과 행의 자리를 내준다. */
  readonly place: RefObject<CurtainPlace | null>;
  readonly playButton: RefObject<HTMLButtonElement | null>;
  readonly doors: Doors;
  /** 이 화면의 줄이나 행을 눌러 연다. */
  readonly press: (auctionId: string) => void;
} {
  const place = useRef<CurtainPlace>(null);
  const playButton = useRef<HTMLButtonElement>(null);
  const pressed = useRef(false);
  const wasOpen = useRef(false);
  /** 한 번 닫았다. 그 뒤로는 앞으로 가기나 링크로 다시 열려도 초점이 하루 그림에 있었다. */
  const hasClosed = useRef(false);
  const lastId = useRef<string | null>(null);

  const press = useCallback(
    (id: string) => {
      pressed.current = true;
      onOpen(id);
    },
    [onOpen]
  );

  useEffect(() => {
    if (open) {
      if (pressed.current || (hasClosed.current && isAdrift(playButton.current)))
        playButton.current?.focus({ preventScroll: true });
    } else if (wasOpen.current) {
      hasClosed.current = true;
      if (auctionId !== null && isAdrift(playButton.current)) place.current?.focus(auctionId);
    }
    pressed.current = false;
    wasOpen.current = open;
    // 여닫을 때만 옮긴다. 앞뒤 공고로 넘길 때는 아래에서 본다.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // 명단의 행에 있던 초점은 다른 공고로 넘기면 갈 곳을 잃는다. 앞뒤 단추에 있었으면 그대로 둔다.
  useEffect(() => {
    const turned = lastId.current !== null && auctionId !== null && lastId.current !== auctionId;
    lastId.current = auctionId;
    if (turned && open && isAdrift(playButton.current))
      playButton.current?.focus({ preventScroll: true });
  }, [auctionId, open]);

  const doors = useMemo(
    () => ({
      opensFrom: () =>
        pressed.current && auctionId !== null ? (place.current?.curtain(auctionId) ?? null) : null,
      closesTo: () => {
        if (auctionId === null) return null;
        place.current?.reveal(auctionId);
        return place.current?.curtain(auctionId) ?? null;
      },
      onClosed
    }),
    [auctionId, onClosed]
  );
  return { place, playButton, doors, press };
}

/**
 * 초점이 갈 곳을 잃었다. 닫힌 무대의 단추에 있던 초점은 브라우저가 버리고, 그림을 누르면 초점이 무대를 감싼 본문 영역으로 간다.
 *
 * @param inside 다시 보기 안의 단추다.
 */
function isAdrift(inside: Element | null): boolean {
  const active = document.activeElement;
  if (active === null || active === document.body || active.closest('[inert]') !== null)
    return true;
  return active !== inside && active.contains(inside);
}
