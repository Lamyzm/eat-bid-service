/**
 * @module 책임: `eaT에서 열기`를 누른 뒤의 차례를 맡는다: 공고 열기를 확장에 부탁하고, eaT 첫 화면을 열고, 공고번호를 복사하고, 무엇을 말할지(말풍선)를 정한다. 공고를
 * 열어 달라는 말은 누를 때만 보낸다(AGENTS 8). 여는 중에 다시 누르면 마지막 누름의 답만 화면에 남긴다.
 */
'use client';

import { useRef, useState } from 'react';

import { copyText } from '@/shared/lib/copy-text';
import { EAT_SITE_URL } from '@/shared/lib/external-urls';

import { openNoticeInEat } from '../utils/site-extension';
import type { EatNotice } from '../utils/open-way';
import { useOpenWay } from './use-open-way';

/** `added`는 확장을 더하고 돌아온 때, `failed`는 확장이 그 공고를 열지 못한 때다. 나머지는 누름의 갈래와 같은 이름이다. */
export type BubbleKind = 'install' | 'added' | 'front' | 'number' | 'failed';

export interface Bubble {
  readonly kind: BubbleKind;
  readonly open: boolean;
  readonly copied: boolean;
}

const CLOSED: Bubble = { kind: 'number', open: false, copied: false };

export function useOpenInEat(notice: EatNotice) {
  const { way, settledWay } = useOpenWay(notice);
  const [opening, setOpening] = useState(false);
  const [bubble, setBubble] = useState<Bubble>(CLOSED);
  const lastPress = useRef(0);

  const say = (kind: BubbleKind, copied = false) => setBubble({ kind, open: true, copied });
  /** 닫히는 동안에는 글이 남아 있어야 하므로 갈래는 그대로 두고 닫기만 한다. */
  const close = () => setBubble((now) => ({ ...now, open: false }));
  const copyNumber = async () => {
    const copied = notice.displayBidNo !== null && (await copyText(notice.displayBidNo));
    setBubble((now) => ({ ...now, copied }));
    return copied;
  };

  async function openWithExtension(noticeId: string, press: number) {
    setOpening(true);
    const shown = await openNoticeInEat(noticeId);
    if (press !== lastPress.current) return;
    setOpening(false);
    if (!shown) say('failed');
  }

  async function press() {
    lastPress.current += 1;
    const turn = lastPress.current;
    close();
    const next = await settledWay();
    switch (next.kind) {
      case 'notice':
        return openWithExtension(next.noticeId, turn);
      case 'install':
        return say('install');
      case 'number':
        return say('number', await copyNumber());
      case 'front': {
        // 새 탭이 앞으로 나오면 이 페이지는 클립보드에 쓸 수 없다. 복사가 먼저다.
        const copied = await copyNumber();
        window.open(EAT_SITE_URL, '_blank', 'noopener');
        if (notice.displayBidNo !== null) say('front', copied);
      }
    }
  }

  // 말풍선을 연 채로 확장을 더하고 돌아왔다. 상태를 따로 두지 않고 단추의 갈래에서 읽는다.
  const added = bubble.kind === 'install' && way.kind === 'notice';
  return {
    way,
    opening,
    bubble: added ? { ...bubble, kind: 'added' as const } : bubble,
    press: () => void press(),
    close,
    copyNumber: () => void copyNumber()
  };
}
