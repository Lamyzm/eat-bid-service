/** @module 책임: 아직 오지 않은 글을 누른 그 자리에서 복사하기 시작하고, 복사하는 중인지와 방금 복사한 글을 기억한다. 못 했으면 알린다(#1737). */
'use client';

import type { ElapsedMilliseconds } from '@eatbid/domain';
import { useEffect, useRef, useState } from 'react';

import { copiedMarkTime } from '@/shared/lib/time-policy';
import { notifyFailure } from '@/shared/ui/notify';

import { copyLater } from '../utils/copy-later';

const MARK: ElapsedMilliseconds = copiedMarkTime;

type Progress =
  | { readonly kind: 'still' }
  | { readonly kind: 'copying' }
  | { readonly kind: 'copied'; readonly text: string };

const STILL: Progress = { kind: 'still' };

export function useLateCopy() {
  const [progress, setProgress] = useState<Progress>(STILL);
  // 더블클릭의 둘째 누름은 화면이 단추를 막기 전에 온다.
  const busy = useRef(false);
  useEffect(() => {
    if (progress.kind !== 'copied') return;
    const timer = setTimeout(() => setProgress(STILL), MARK);
    return () => clearTimeout(timer);
  }, [progress]);
  const copy = async (compose: () => Promise<string>) => {
    if (busy.current) return;
    busy.current = true;
    setProgress({ kind: 'copying' });
    const text = compose();
    const copied = await copyLater(text);
    busy.current = false;
    if (copied) {
      setProgress({ kind: 'copied', text: await text });
      return;
    }
    setProgress(STILL);
    // 말하지 않으면 앞서 복사한 다른 업체의 글을 붙여 넣는다.
    notifyFailure('복사하지 못했어요', { id: 'kakao-copy' });
  };
  return { progress, copy };
}
