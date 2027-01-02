/** @module 책임: 휴대폰에서 연 주소를 PC로 보내는 두 길(공유 창·복사)과 복사했다는 표시를 소유한다. 공유 창이 없는 브라우저에서는 복사로 바꾼다. */
'use client';

import { useState } from 'react';

export interface SendAddress {
  readonly copied: boolean;
  readonly send: () => Promise<void>;
  readonly copy: () => Promise<void>;
}

export function useSendAddress(url: string): SendAddress {
  const [copied, setCopied] = useState(false);
  async function copy() {
    // 클립보드가 막혀도 주소가 화면에 크게 있어 손으로 옮길 수 있다. 복사하지 못했으면 복사했다고 하지 않는다.
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  async function send() {
    if (typeof navigator.share !== 'function') {
      await copy();
      return;
    }
    // 공유 창을 그냥 닫아도 거절로 온다. 알릴 실패가 아니다.
    await navigator.share({ url }).catch(() => undefined);
  }
  return { copied, send, copy };
}
