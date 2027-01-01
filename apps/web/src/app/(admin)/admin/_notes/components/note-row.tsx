/**
 * @module 책임: 연락 기록 한 줄 — 머리(시각·연락 방법·바꾼 다시 연락할 날)·내용·남긴 사람 — 과 그 줄의 `숨기기`를 그린다(admin-ia spec §1.3).
 * 숨기기는 창 없이 같은 자리에서 `그대로 두기`를 먼저 두고 `숨기기 확인`을 한 번 더 받는다. 숨긴 줄은 판에서 빠지므로 초점은 판 제목으로 간다.
 * 줄의 뼈대는 공식 `Item`이다(#883).
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

import type { OperatorNote, OperatorNoteTarget } from '@/api/operator';
import { Button } from '@/shared/ui/button';
import { Item, ItemActions, ItemContent } from '@/shared/ui/item';
import { LoadingButton } from '@/shared/ui/loading-button';
import { FactLine } from '@/shared/ui/fact-line';

import { useRetractNote } from '../hooks/use-notes';
import { noteHeadFacts, noteLabel } from '../utils/present-note';

interface NoteRowProps {
  readonly target: OperatorNoteTarget;
  readonly note: OperatorNote;
  readonly today: Temporal.PlainDate;
  /** 숨긴 뒤 초점을 받을 판 제목의 id다. */
  readonly headingId: string;
}

export function NoteRow({ target, note, today, headingId }: NoteRowProps) {
  const retract = useRetractNote(target);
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
    <Item
      render={<li />}
      // 공식 Item은 둥근 테두리 칸이다. 판 안에서 윗줄 하나로 나뉘는 기록 줄이라 칸 꼴(테두리·반경·여백·간격·줄바꿈·글자)을 판 꼴로 덮는다.
      className='flex-nowrap items-start gap-3 rounded-none border-0 border-t border-line px-3.5 py-3 text-body'
    >
      <ItemContent className='min-w-0 gap-1'>
        <FactLine
          facts={noteHeadFacts(note, today)}
          className='text-label text-ink-3 tabular-nums'
        />
        <p className='text-body break-words whitespace-pre-line'>{note.body}</p>
        {retract.isError ? (
          <p role='alert' className='text-label text-danger'>
            숨기지 못했어요
          </p>
        ) : null}
      </ItemContent>
      {asking ? (
        // 그대로 두기를 위에 둔다 — 처음 단추와 같은 자리에 숨기기 확인이 오면 두 번 누름 한 번으로 숨겨진다.
        <ItemActions role='group' aria-label={label} className='flex-col items-end gap-2'>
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
            aria-label={`숨기기 확인 — ${label}`}
            loading={retract.isPending}
            onClick={() =>
              retract.mutate(note.noteId, {
                onSuccess: () => document.getElementById(headingId)?.focus()
              })
            }
            onKeyDown={closeOnEscape}
          >
            숨기기 확인
          </LoadingButton>
        </ItemActions>
      ) : (
        <ItemActions>
          <Button
            ref={start}
            variant='ghost'
            size='sm'
            className='text-ink-2'
            aria-label={`${label} 숨기기`}
            onClick={() => ask(true)}
          >
            숨기기
          </Button>
        </ItemActions>
      )}
    </Item>
  );
}
