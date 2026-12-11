/**
 * @module 책임: 연락 기록 한 줄 — 머리(시각·연락 방법·바꾼 다시 연락할 날)·내용·남긴 사람 — 과 그 줄의 `가리기`를 그린다(admin-ia spec §1.3).
 * 가리기는 창 없이 같은 자리에서 `그대로 두기`를 먼저 두고 `가리기 확인`을 한 번 더 받는다. 가린 줄은 판에서 빠지므로 초점은 판 제목으로 간다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

import type { OperatorNote } from '@/api/operator';
import { Button } from '@/shared/ui/button';
import { LoadingButton } from '@/shared/ui/loading-button';

import { useRetractNote } from '../hooks/use-customer-notes';
import { noteHeadText, noteLabel } from '../utils/present-note';

interface NoteRowProps {
  readonly workspaceId: string;
  readonly note: OperatorNote;
  readonly today: Temporal.PlainDate;
  /** 가린 뒤 초점을 받을 판 제목의 id다. */
  readonly headingId: string;
}

export function NoteRow({ workspaceId, note, today, headingId }: NoteRowProps) {
  const retract = useRetractNote(workspaceId);
  const [asking, setAsking] = useState(false);
  // 확인 단계로 바뀌면 누른 단추가 사라진다. 초점은 안전한 쪽(그대로 두기)으로, 물러서면 처음 단추로 돌린다.
  const keep = useRef<HTMLButtonElement>(null);
  const start = useRef<HTMLButtonElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    (asking ? keep : start).current?.focus();
  }, [asking]);
  const ask = (next: boolean) => {
    moved.current = true;
    setAsking(next);
  };
  const label = noteLabel(note, today);
  const closeOnEscape = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Escape' && !retract.isPending) ask(false);
  };

  return (
    <li className='flex items-start gap-3 border-t border-line px-3.5 py-3'>
      <div className='grid min-w-0 flex-1 gap-1'>
        <p className='text-label text-ink-3 tabular-nums'>{noteHeadText(note, today)}</p>
        <p className='text-body break-words whitespace-pre-line'>{note.body}</p>
        {retract.isError ? (
          <p role='alert' className='text-label text-danger'>
            가리지 못했어요. 잠시 후 다시 눌러 주세요.
          </p>
        ) : null}
      </div>
      {asking ? (
        // 그대로 두기를 위에 둔다 — 처음 단추와 같은 자리에 가리기 확인이 오면 두 번 누름 한 번으로 가려진다.
        <span role='group' aria-label={label} className='flex flex-col items-end gap-2'>
          <Button
            ref={keep}
            size='sm'
            variant='ghost'
            disabled={retract.isPending}
            onClick={() => ask(false)}
            onKeyDown={closeOnEscape}
          >
            그대로 두기
          </Button>
          <LoadingButton
            size='sm'
            variant='ghost'
            className='text-danger hover:text-danger'
            aria-label={`가리기 확인 — ${label}`}
            loading={retract.isPending}
            onClick={() =>
              retract.mutate(note.noteId, {
                onSuccess: () => document.getElementById(headingId)?.focus()
              })
            }
            onKeyDown={closeOnEscape}
          >
            가리기 확인
          </LoadingButton>
        </span>
      ) : (
        <Button
          ref={start}
          variant='ghost'
          size='sm'
          className='text-ink-2'
          aria-label={`${label} 가리기`}
          onClick={() => ask(true)}
        >
          가리기
        </Button>
      )}
    </li>
  );
}
