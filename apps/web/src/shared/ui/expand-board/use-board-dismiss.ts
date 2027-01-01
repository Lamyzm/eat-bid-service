/**
 * @module 책임: 열린 칸을 Esc와 바깥 누르기로 닫을지 가른다. 먼저 닫힐 것(고르기 창·메뉴·툴팁)이 떠 있거나 다른 것을 누른 것이면 칸은 그대로 둔다 —
 * 한 번 누를 때 한 가지 일만 한다. Esc는 칸 안으로 들어간 만큼 한 단계씩 나온다.
 */
'use client';

import { useEffect, useEffectEvent } from 'react';

/** 떠 있는 고르기 창·메뉴의 손잡이다. 이것이 있으면 바깥 누르기는 그 창을 닫는 일이다. */
const OPEN_POPUP = '[aria-haspopup][aria-expanded="true"]';
/**
 * 바깥이라도 저마다 할 일이 있는 자리다. 머리의 사업장 고르기나 찾기를 누를 때 펼친 칸이 닫히면 안 된다. 옆으로 비킨 칸은 제 단추가 받고, 펼칠 수 없는
 * 칸은 할 일이 없으니 바깥으로 친다 — 누르면 판이 닫혀 그 칸이 제 모습(입력칸)으로 돌아온다.
 */
const HAS_OWN_JOB =
  'a, button, input, select, textarea, label, [data-slot="board-tile"][data-expanded], [data-base-ui-portal]';

function isEmptyGround(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(HAS_OWN_JOB) === null;
}

export function useBoardDismiss(
  open: boolean,
  {
    onEscape,
    onGround
  }: {
    readonly onEscape: () => void;
    /** 판 바깥의 빈 바탕을 눌렀다. */
    readonly onGround: () => void;
  }
) {
  const escape = useEffectEvent(onEscape);
  const dismiss = useEffectEvent(onGround);
  useEffect(() => {
    if (!open) return;
    // 누르기 시작한 자리도 본다. 펼친 칸 안에서 글을 끌어 고르다 바깥에서 놓으면 닫히지 않는다.
    let pressedGround = false;
    const onPointerDown = (event: PointerEvent) => {
      pressedGround = isEmptyGround(event.target) && document.querySelector(OPEN_POPUP) === null;
    };
    const onClick = (event: MouseEvent) => {
      // 두 번 눌러 연 칸의 둘째 누름은 그사이 비켜난 다른 칸이나 바탕에 떨어진다. 같은 자리에서 이어진 누름은 닫으라는 뜻이 아니다.
      const isRepeat = event.detail > 1;
      if (!isRepeat && pressedGround && isEmptyGround(event.target)) dismiss();
      pressedGround = false;
    };
    // 떠 있는 창은 document에서 Esc를 받아 더 올라가지 않게 막는다(Base UI). 그래서 window까지 온 Esc만 이 칸의 것이다.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
      escape();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('click', onClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('click', onClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);
}
