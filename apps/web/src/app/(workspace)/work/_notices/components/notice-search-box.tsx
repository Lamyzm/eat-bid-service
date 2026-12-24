/** @module 책임: 학교·지역 이름을 적는 찾기 칸과, 적은 글이 지역·품목 이름일 때 칸 아래에 뜨는 거름 줄을 그린다. 줄은 표 위에 떠서 아래를 밀지 않는다. */
'use client';

import { useState } from 'react';

import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';

import { MAX_SEARCH_LENGTH } from '@/app/(workspace)/work/_utils/notice-search';
import type { SearchText } from '../hooks/use-search-text';
import type { NamePick } from '../utils/present-name-picks';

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
  return (
    <div
      data-slot='notices-search'
      onFocus={() => setOpen(true)}
      onBlur={({ currentTarget, relatedTarget }) => {
        if (!currentTarget.contains(relatedTarget)) setOpen(false);
      }}
    >
      <Input
        type='search'
        className='h-10.5 w-full min-w-0 xl:w-44'
        aria-label='학교·지역 이름으로 찾기'
        placeholder='학교·지역 이름'
        maxLength={MAX_SEARCH_LENGTH}
        value={text}
        onChange={(event) =>
          write(event.target.value, (event.nativeEvent as InputEvent).isComposing)
        }
        onCompositionEnd={(event) => write(event.currentTarget.value, false)}
      />
      {/* 고르면 적은 글이 지워지고 거름이 걸리는 단추다. 칸을 채우는 값이 아니라서 combobox의 후보로 두지 않는다. */}
      {open && picks.length > 0 ? (
        <ul aria-label='지역·품목으로 보기'>
          {picks.map((pick) => (
            <li key={pick.key}>
              <Button
                variant='ghost'
                className='w-full justify-start'
                onClick={() => {
                  setOpen(false);
                  onPick(pick);
                }}
              >
                {pick.name} 공고 보기
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
