/** @module 책임: 학교 이름으로 찾는 칸이다. 누르거나 글이 있으면 왼쪽 빈자리로 넓어지고 옆 단추는 움직이지 않는다. 적는 동안은 이 칸만 바뀌고, 손을 멈추면 목록이 그 이름으로 바뀐다. */
'use client';

import type { ElapsedMilliseconds } from '@eatbid/domain';
import { useEffect, useState } from 'react';

import { searchPause } from '@/shared/lib/time-policy';
import { Input } from '@/shared/ui/input';

import './notice-search.css';

const PAUSE: ElapsedMilliseconds = searchPause.typing;

export function NoticeSearch({
  q,
  onSearch
}: {
  readonly q: string;
  readonly onSearch: (q: string) => void;
}) {
  const [text, setText] = useState(q);
  useEffect(() => {
    if (text.trim() === q) return;
    const timer = setTimeout(() => onSearch(text.trim()), PAUSE);
    return () => clearTimeout(timer);
  }, [text, q, onSearch]);
  return (
    <div data-slot='notice-search'>
      <div data-slot='notice-search-field'>
        <Input
          type='search'
          aria-label='학교 이름으로 찾기'
          placeholder='학교 이름'
          autoComplete='off'
          value={text}
          onChange={(event) => setText(event.target.value)}
          className='h-full border-transparent bg-press px-3 text-label'
        />
      </div>
    </div>
  );
}
