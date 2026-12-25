/** @module 책임: 찾기 칸에 적는 글을 바로 보이고, 잠깐 멈추면 거름으로 넘긴다. 한글을 조합하는 동안에는 넘기지 않는다. 밖에서 조건을 지우면 칸도 비운다. */
'use client';

import type { ElapsedMilliseconds } from '@eatbid/domain';
import { useEffect, useRef, useState } from 'react';

import { settleWait } from '@/shared/lib/time-policy';

const SETTLED: ElapsedMilliseconds = settleWait.search;

export interface SearchText {
  readonly text: string;
  readonly write: (text: string, composing: boolean) => void;
  /** 칸을 비우고, 아직 넘기지 않은 글도 버린다. */
  readonly reset: () => void;
}

export function useSearchText(applied: string, apply: (text: string) => void): SearchText {
  const [text, setText] = useState(applied);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** 이 칸이 마지막으로 넘긴 글이다. 밖에서 바뀐 것과 가른다. */
  const sent = useRef(applied);
  useEffect(() => {
    if (applied === sent.current) return;
    sent.current = applied;
    clearTimeout(timer.current);
    setText(applied);
  }, [applied]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return {
    text,
    write(next, composing) {
      setText(next);
      clearTimeout(timer.current);
      if (composing) return;
      timer.current = setTimeout(() => {
        sent.current = next.trim();
        apply(sent.current);
      }, SETTLED);
    },
    reset() {
      clearTimeout(timer.current);
      sent.current = '';
      setText('');
    }
  };
}
