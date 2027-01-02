/**
 * @module 책임: 도움말 찾기 칸과 그 아래에 뜨는 글 목록을 그린다. 첫 화면의 큰 칸과 머리의 작은 칸이 같은 부품이다. 적는 동안 바로 찾고, `찾기`나 엔터는 찾은 첫 글로 초점을
 * 옮긴다.
 */
'use client';

import { useId, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';

import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';

import { HelpLink } from '@/app/(help)/help/_components/help-link';
import { usePassed } from '../hooks/use-passed';
import { findHelp } from '../utils/find-help';
import './help-find.css';

const SHOWN = 6;
const NONE = '맞는 글이 없어요. 짧은 단어로 다시 찾아보세요.';

// 한글을 조합하는 중의 엔터와 Esc는 글자를 정하는 글쇠다.
const pressed = (event: KeyboardEvent, key: string) =>
  event.key === key && !event.nativeEvent.isComposing;

export function HelpFind({ size }: { readonly size: 'big' | 'small' }) {
  const field = useId();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const { box, passed } = usePassed();
  const [typed, setTyped] = useState('');
  const [open, setOpen] = useState(false);
  const asked = typed.trim() !== '';
  const found = asked ? findHelp(typed).slice(0, SHOWN) : [];
  const big = size === 'big';

  function goToFirst() {
    if (!asked) {
      input.current?.focus();
      return;
    }
    // Esc로 닫아 둔 목록이면 먼저 펼쳐야 초점을 받는다.
    flushSync(() => setOpen(true));
    list.current?.querySelector('a')?.focus();
  }
  function closeOnEscape(event: KeyboardEvent) {
    if (!pressed(event, 'Escape')) return;
    // 목록이 사라지면 그 안에 있던 초점도 사라진다. 칸으로 먼저 돌려준다.
    input.current?.focus();
    setOpen(false);
  }
  function closeWhenLeft(event: FocusEvent) {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }
  function picked() {
    setOpen(false);
    setTyped('');
  }

  return (
    <search
      ref={box}
      data-slot='help-find'
      data-size={size}
      data-past={big && passed ? '' : undefined}
      onBlur={closeWhenLeft}
    >
      <div data-slot='help-find-box'>
        <label htmlFor={field}>
          <Icons.search aria-hidden='true' />
          <span className='sr-only'>도움말 찾기</span>
        </label>
        <Input
          ref={input}
          id={field}
          type='search'
          autoComplete='off'
          enterKeyHint='search'
          placeholder={big ? '예: 값이 안 나와요' : '도움말 찾기'}
          value={typed}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setTyped(event.target.value);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            closeOnEscape(event);
            if (!pressed(event, 'Enter')) return;
            // 막지 않으면 초점이 옮겨 간 링크까지 이 엔터로 눌린다.
            event.preventDefault();
            goToFirst();
          }}
        />
        {big ? <Button onClick={goToFirst}>찾기</Button> : null}
        {open && asked ? (
          <div ref={list} data-slot='help-found'>
            {found.length === 0 ? (
              <p>{NONE}</p>
            ) : (
              <ul>
                {found.map(({ title, href }) => (
                  <li key={href}>
                    {/* 누르는 순간 초점이 칸을 떠나면 목록이 먼저 닫혀 누른 링크가 사라진다. */}
                    <HelpLink
                      href={href}
                      onKeyDown={closeOnEscape}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={picked}
                    >
                      {title}
                    </HelpLink>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
        <p role='status' className='sr-only'>
          {asked ? (found.length === 0 ? NONE : `찾은 글 ${found.length}개`) : ''}
        </p>
      </div>
    </search>
  );
}
