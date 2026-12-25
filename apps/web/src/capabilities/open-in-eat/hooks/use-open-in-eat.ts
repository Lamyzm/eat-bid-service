/**
 * @module 책임: `eaT에서 열기`를 누른 뒤의 차례를 맡는다: 공고 열기를 확장에 부탁하고, eaT 첫 화면을 열고, 공고번호를 복사하고, 그 결과를 말풍선에 싣는다. 공고를 열어
 * 달라는 말은 누를 때만 보낸다(AGENTS 8). 기다리는 사이에 다시 누르면 마지막 누름만 남긴다.
 */
'use client';

import { useRef, useState, type RefObject } from 'react';

import { copyText } from '@/shared/lib/copy-text';
import { EAT_SITE_URL } from '@/shared/lib/external-urls';

import { bubbleNow, CLOSED_BUBBLE, type Bubble, type BubbleKind } from '../utils/bubble';
import type { EatNotice } from '../utils/open-way';
import { openNoticeInEat } from '../utils/site-extension';
import { useOpenWay } from './use-open-way';

export function useOpenInEat(notice: EatNotice, button: RefObject<HTMLElement | null>) {
  const { way, settledWay } = useOpenWay(notice);
  const [opening, setOpening] = useState(false);
  const [bubble, setBubble] = useState(CLOSED_BUBBLE);
  const presses = useRef(0);
  const shown = bubbleNow(bubble, way.kind);
  // 판정이 닫으라고 한 말풍선을 열린 채 기억해 두면, 할 일이 되돌아왔을 때 누르지 않았는데 다시 열린다.
  if (shown.open !== bubble.open) setBubble(shown);

  const say = (kind: BubbleKind, more: Partial<Pick<Bubble, 'copied' | 'quiet'>> = {}) =>
    setBubble({ ...CLOSED_BUBBLE, ...more, kind, open: true });
  /** 닫히는 동안에는 글이 남아 있어야 하므로 갈래는 그대로 두고 닫기만 한다. */
  const close = () => setBubble((now) => ({ ...now, open: false }));
  const copyNumber = async () => {
    const copied = notice.displayBidNo !== null && (await copyText(notice.displayBidNo));
    setBubble((now) => ({ ...now, copied }));
    return copied;
  };

  async function press() {
    presses.current += 1;
    const mine = presses.current;
    const pressedAgain = () => mine !== presses.current;
    close();
    const next = await settledWay();
    if (pressedAgain()) return;
    setOpening(next.kind === 'notice');
    switch (next.kind) {
      case 'notice': {
        const opened = await openNoticeInEat(next.noticeId);
        if (pressedAgain()) return;
        setOpening(false);
        if (!opened) say('failed', { quiet: document.activeElement !== button.current });
        return;
      }
      case 'install':
        return say('install');
      case 'number': {
        const copied = await copyNumber();
        if (!pressedAgain()) say('number', { copied });
        return;
      }
      case 'front': {
        // 새 탭이 앞으로 나오면 이 페이지는 클립보드에 쓸 수 없다. 복사가 먼저다.
        const copied = await copyNumber();
        if (pressedAgain()) return;
        window.open(EAT_SITE_URL, '_blank', 'noopener');
        if (notice.displayBidNo !== null) say('front', { copied });
      }
    }
  }

  return {
    way: way.kind,
    opening,
    bubble: shown,
    press: () => void press(),
    close,
    copyNumber: () => void copyNumber()
  };
}
