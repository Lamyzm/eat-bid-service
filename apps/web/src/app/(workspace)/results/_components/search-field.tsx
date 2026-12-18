/**
 * @module 책임: 결과 판의 `학교, 공고번호` 찾기 칸을 그린다. 치는 동안은 칸이 제 글을 들고, 잠깐 멈추면 주소에 써서 목록을 서버가 다시
 * 거르게 한다 — 한 글자마다 서버에 묻지 않는다(시안 R3 `.find`).
 */
'use client';

import type { ElapsedMilliseconds } from '@eatbid/domain';
import { useEffect, useRef, useState } from 'react';

import { cn } from '@/shared/lib/cn';
import { inputSettle } from '@/shared/lib/time-policy';
import { Icons } from '@/shared/ui/icons';

const SETTLE_AFTER: ElapsedMilliseconds = inputSettle.search;

export function SearchField({
  value,
  onChange,
  className
}: {
  /** 주소의 찾기 글. 바깥에서 지우면(조건 빼기) 칸도 비운다. */
  readonly value: string;
  readonly onChange: (text: string) => void;
  readonly className?: string;
}) {
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  const latest = useRef(onChange);
  useEffect(() => {
    latest.current = onChange;
  }, [onChange]);
  if (seen !== value) {
    // 렌더 중 맞추기: 주소 글이 바깥에서 바뀌면 칸 글을 그것으로 되돌린다(effect로 미루면 옛 글이 한 번 그려진다).
    setSeen(value);
    setText(value);
  }
  useEffect(() => {
    if (text === value) return;
    const timer = setTimeout(() => latest.current(text), SETTLE_AFTER);
    return () => clearTimeout(timer);
  }, [text, value]);
  return (
    <label
      className={cn(
        'flex h-10 w-60 items-center gap-2 rounded-control bg-press px-3 text-ink-3 focus-within:ring-2 focus-within:ring-brand max-sm:order-last max-sm:w-full',
        className
      )}
    >
      <span className='sr-only'>학교, 공고번호 찾기</span>
      <Icons.search aria-hidden className='size-4 shrink-0' />
      <input
        type='search'
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder='학교, 공고번호'
        className='h-full min-w-0 flex-1 bg-transparent text-label text-ink-1 outline-none placeholder:text-ink-3'
      />
    </label>
  );
}
