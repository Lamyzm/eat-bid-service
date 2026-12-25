/** @module 책임: 학교·지역 이름을 적는 찾기 칸과, 적은 글이 지역·품목 이름일 때 칸 아래에 뜨는 거름 줄을 그린다. 줄은 표 위에 떠서 아래를 밀지 않는다. */
'use client';

import { useRef, useState, type KeyboardEvent } from 'react';

import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';

import { MAX_SEARCH_LENGTH } from '@/app/(workspace)/work/_utils/notice-search';
import type { SearchText } from '../hooks/use-search-text';
import { enterPick, type NamePick } from '../utils/present-name-picks';

export function NoticeSearchBox({
  search: { text, write },
  picks,
  onPick
}: {
  readonly search: SearchText;
  readonly picks: readonly NamePick[];
  readonly onPick: (pick: NamePick) => void;
}) {
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const lines = useRef<HTMLUListElement>(null);
  const [first] = picks;
  const pick = (picked: NamePick) => {
    setOpen(false);
    onPick(picked);
  };
  /** 줄만 닫는다. 적은 글이나 판의 칸까지 함께 닫히지 않는다. */
  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.nativeEvent.isComposing || !open || !first) return;
    event.preventDefault();
    event.stopPropagation();
    input.current?.focus();
    setOpen(false);
  };
  return (
    <div
      data-slot='notices-search'
      onFocus={() => setOpen(true)}
      onBlur={({ currentTarget, relatedTarget }) => {
        if (!currentTarget.contains(relatedTarget)) setOpen(false);
      }}
    >
      <Input
        ref={input}
        type='search'
        className='h-10.5 w-full min-w-0'
        aria-label='학교·지역 이름으로 찾기'
        placeholder='학교·지역 이름'
        maxLength={MAX_SEARCH_LENGTH}
        value={text}
        onChange={(event) => {
          setOpen(true);
          write(event.target.value, (event.nativeEvent as InputEvent).isComposing);
        }}
        onKeyDown={(event) => {
          closeOnEscape(event);
          // `김해`를 적고 Enter를 누른 사람은 김해 공고를 찾는다. 글자로만 찾으면 학교 이름에 `김해`가 없는 공고가 빠진다.
          if (event.key !== 'Enter' || event.nativeEvent.isComposing || !open || !first) return;
          // 막지 않으면 같은 Enter가 초점이 옮겨 간 첫 줄의 단추까지 누른다.
          event.preventDefault();
          const only = enterPick(picks);
          if (only !== null) pick(only);
          // 같은 이름이 여럿이면 대신 고르지 않고 첫 줄로 초점을 옮겨 고르게 한다.
          else lines.current?.querySelector('button')?.focus();
        }}
        onCompositionEnd={(event) => write(event.currentTarget.value, false)}
      />
      {/* 고르면 적은 글이 지워지고 거름이 걸리는 단추다. 칸을 채우는 값이 아니라서 combobox의 후보로 두지 않는다. */}
      {open && picks.length > 0 ? (
        <ul ref={lines} aria-label='지역·품목으로 보기'>
          {picks.map((line) => (
            <li key={line.key}>
              <Button
                variant='ghost'
                className='w-full justify-start'
                onKeyDown={closeOnEscape}
                onClick={() => pick(line)}
              >
                {line.name} 공고 보기
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
