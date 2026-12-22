/**
 * @module 책임: 펼쳐서 고르는 부품(칩 펼침·사업장 고르기)이 함께 쓰는 펼침 규칙 — 펼친 동안의 체크와 찾기 글, `적용`·바깥 누름·단추 다시 누름은
 * 반영하고 Esc는 버리는 닫힘 — 을 한 곳에서 맡는다(#1177).
 */
'use client';

import { useState } from 'react';

interface PendingPickOptions<Pending> {
  /** 펼칠 때 체크를 무엇으로 시작할지다(대개 적용된 값). */
  readonly start: () => Pending;
  /** 반영할 때 부른다. 바뀌지 않았으면 알리지 않는 판단은 부르는 쪽이 한다. */
  readonly commit: (pending: Pending) => void;
}

/**
 * 펼침 상태다. `onOpenChange`는 Base UI Popover의 열림 바꿈을 그대로 받는다 — 닫힌 까닭이 Esc면 펼친 동안의 체크를 버리고, 그 밖(바깥 누름·
 * 단추 다시 누름)은 반영한다(시안 `firmpick.js`, 사업장 고르기 인수 기준).
 */
export function usePendingPick<Pending>({ start, commit }: PendingPickOptions<Pending>) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<Pending>(start);
  const [query, setQuery] = useState('');

  function onOpenChange(next: boolean, details: { readonly reason: string }) {
    if (next) {
      setPending(start());
      setQuery('');
    } else if (details.reason !== 'escape-key') {
      commit(pending);
    }
    setOpen(next);
  }

  function apply() {
    commit(pending);
    setOpen(false);
  }

  return {
    open,
    close: () => setOpen(false),
    pending,
    setPending,
    query,
    setQuery,
    onOpenChange,
    apply
  };
}
