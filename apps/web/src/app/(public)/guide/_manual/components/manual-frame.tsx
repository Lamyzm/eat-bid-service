/**
 * @module 책임: 설명서의 틀 — 제목과 번호 목록, 본문 자리, 좁은 창에서 떠 있는 `사진 번호` 단추와 그 판 — 을 조립한다(#1633). 전화로 "5번 보세요"라고
 * 하면 어디서든 한두 번 눌러 그 사진으로 간다.
 */
'use client';

import { useState, type ReactNode } from 'react';

import { Button } from '@/shared/ui/button';
import { Sheet, SheetContent, SheetTitle } from '@/shared/ui/sheet';

import { useReadingStep } from '../hooks/use-reading-step';
import type { ManualIndexPart } from '../utils/manual-steps';
import { ManualNumbers } from './manual-numbers';
import { useSceneTurns } from './scene-turns';

import './manual-frame.css';

export function ManualFrame({
  titleId,
  parts,
  children
}: {
  readonly titleId: string;
  readonly parts: readonly ManualIndexPart[];
  readonly children: ReactNode;
}) {
  const { root, index, now, passed, pick } = useReadingStep();
  const { tell } = useSceneTurns();
  const [open, setOpen] = useState(false);
  const show = (next: boolean) => {
    setOpen(next);
    tell({ type: 'covered', covered: next });
  };
  const choose = (no: number | null) => {
    if (no !== null) pick(no);
    if (open) show(false);
  };
  return (
    <div ref={root} data-slot='manual'>
      <aside ref={index} aria-labelledby={titleId}>
        <h1 id={titleId}>사용 설명서</h1>
        <nav aria-label='사진 번호'>
          <ManualNumbers parts={parts} now={now} onPick={choose} />
        </nav>
      </aside>
      <div data-slot='manual-body'>{children}</div>
      <Button
        data-slot='manual-float'
        data-up={passed ? '' : undefined}
        aria-haspopup='dialog'
        aria-expanded={open}
        onClick={() => show(true)}
      >
        사진 번호 <b>{now}</b>
      </Button>
      <Sheet open={open} onOpenChange={show}>
        <SheetContent side='bottom' data-manual-sheet=''>
          <SheetTitle>사진 번호</SheetTitle>
          <ManualNumbers parts={parts} now={now} onPick={choose} />
        </SheetContent>
      </Sheet>
    </div>
  );
}
