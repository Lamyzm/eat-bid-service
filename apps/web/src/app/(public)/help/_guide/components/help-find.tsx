/**
 * @module 책임: 화면에 뜬 문구를 적는 칸과 찾은 글 목록을 그린다. 적은 것이 없으면 놓는 쪽이 넣은 묶음 목록을 그대로 보인다(#1596).
 */
'use client';

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

import { Icons } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';

import type { HelpTopicId } from '../utils/help-groups';
import { HELP_FIND_ID, HELP_HOME_ID } from '../utils/help-place';
import { findHelp, type HelpSearchText } from '../utils/help-search';

import { HelpRow } from './help-row';
import { HelpPick, useHelpSelection } from './help-selection';

/** 묶음 목록과 같은 높이에 들어가는 수다. */
const SHOWN = 6;

export interface HelpTopic {
  readonly id: HelpTopicId;
  readonly name: ReactNode;
  readonly where: string | null;
}

function HelpFound({ topics }: { readonly topics: readonly HelpTopic[] }) {
  if (topics.length === 0) return <p data-slot='help-none'>맞는 문구가 없어요</p>;
  return (
    <ul>
      {topics.map((topic) => (
        <li key={topic.id}>
          <HelpPick to={topic.id} data-slot='help-row'>
            <HelpRow name={topic.name} note={topic.where} />
          </HelpPick>
        </li>
      ))}
    </ul>
  );
}

function HelpQuery({
  topics,
  texts,
  children
}: {
  readonly topics: readonly HelpTopic[];
  readonly texts: readonly HelpSearchText[];
  readonly children: ReactNode;
}) {
  const [typed, setTyped] = useState('');
  const field = useId();
  const results = useRef<HTMLDivElement>(null);
  const found =
    typed.trim() === ''
      ? null
      : findHelp(texts, typed)
          .slice(0, SHOWN)
          .flatMap((id) => topics.filter((topic) => topic.id === id));

  /** 한글을 조합하는 중의 엔터는 글자를 정하는 글쇠라 지나친다. */
  function goToFirst(event: KeyboardEvent) {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    results.current?.querySelector('a')?.focus();
  }

  return (
    <>
      <search>
        <label htmlFor={field} data-slot='help-field'>
          <Icons.search aria-hidden='true' />
          <span className='sr-only'>화면에 뜬 문구</span>
          <Input
            id={field}
            type='search'
            autoComplete='off'
            enterKeyHint='search'
            placeholder='문구를 적어 주세요'
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            onKeyDown={goToFirst}
          />
        </label>
      </search>
      <div ref={results} data-slot='help-results'>
        {found === null ? children : <HelpFound topics={found} />}
      </div>
      <p role='status' className='sr-only'>
        {found === null || found.length === 0 ? '' : `찾은 글 ${found.length}개`}
        {found?.length === 0 ? '맞는 문구가 없어요' : ''}
      </p>
    </>
  );
}

/** `다른 문구 찾기`나 `도움말`을 눌러 돌아올 때마다 빈 칸에서 시작한다. 뒤로 가기로 돌아오면 적은 것이 남는다. */
export function HelpFind(props: {
  readonly topics: readonly HelpTopic[];
  readonly texts: readonly HelpSearchText[];
  readonly children: ReactNode;
}) {
  const { picksOf } = useHelpSelection();
  return <HelpQuery key={picksOf(HELP_FIND_ID) + picksOf(HELP_HOME_ID)} {...props} />;
}
