/**
 * @module 책임: 고객 화면과 업체 한 곳 화면의 연락 기록 판 — 저장 한 줄(고객 화면은 접어 둠), 최근 10줄과 `더 보기`, 접어 둔 숨긴 기록 — 을 조립한다(admin-ia spec
 * §1.3, README §5.3, #712). 대상은 고객이나 업체 하나이고 두 기록은 합치지 않는다. 판을 못 읽어도 화면은 선다. 그 자리에서 실패 한 줄과 다시
 * 읽기만 낸다.
 */
'use client';

import { Temporal } from '@eatbid/domain';
import { customerStateCopy } from '@eatbid/state-words';
import { useRef, useState } from 'react';

import type {
  OperatorNoteBoardV1Response,
  OperatorNoteTarget,
  OperatorRetractedNote
} from '@/api/operator';
import { stateActionLabel } from '@/shared/lib/state-action';
import { Button } from '@/shared/ui/button';
import { Collapsible, CollapsibleTrigger } from '@/shared/ui/collapsible';
import { Skeleton } from '@/shared/ui/skeleton';

import { useNotes } from '../hooks/use-notes';
import { followUpStanding } from '../utils/follow-up';
import { retractedText } from '../utils/present-note';
import { NoteForm } from './note-form';
import { NoteRow } from './note-row';

const FIRST_ROWS = 10;
// 실패 문장은 상태 사전에서 가져온다(apps/web AGENTS 화면 상태).
const readFailure = customerStateCopy('cell.read-failed', { subject: '연락 기록' });
const RETRY_LABEL = stateActionLabel('cell.read-failed', 'retry');
const HEADING_ID = 'notes-title';
const RETRACTED_ID = 'notes-retracted';

interface NoteBoardProps {
  readonly target: OperatorNoteTarget;
  /** 다시 연락할 날 칸을 두지 않는다(`영업 안 함`이 켜진 업체). */
  readonly followUpClosed?: boolean;
  /** 저장 줄을 `기록하기`로 접어 두고 남긴 기록부터 보인다. 연락보다 다른 일로 더 자주 여는 고객 화면이 쓴다. */
  readonly foldForm?: boolean;
}

/**
 * `더 보기`와 숨긴 기록의 펼침은 판 머리가 갖는다. 다시 읽기가 한 번 실패했다 돌아와도 펼쳐 둔 것이 접히지 않게 판 본문 밖에 둔다.
 */
export function NoteBoard({ target, followUpClosed = false, foldForm = false }: NoteBoardProps) {
  const read = useNotes(target);
  const [writing, setWriting] = useState(!foldForm);
  const fold = useRef<HTMLButtonElement>(null);
  const [all, setAll] = useState(false);
  const [showRetracted, setShowRetracted] = useState(false);

  switch (read.kind) {
    case 'reading':
      return (
        <NoteBoardFrame>
          <NoteBoardSkeleton withForm={!foldForm} />
        </NoteBoardFrame>
      );
    case 'failed':
      return (
        <NoteBoardFrame>
          <p role='alert' className='flex items-center gap-2 px-3.5 pb-4 text-label text-ink-3'>
            {readFailure.title}
            <Button variant='outline' size='sm' onClick={read.retry}>
              {RETRY_LABEL}
            </Button>
          </p>
        </NoteBoardFrame>
      );
    case 'ready':
      return (
        <Collapsible open={writing} onOpenChange={setWriting}>
          <NoteBoardFrame
            action={
              foldForm ? (
                <CollapsibleTrigger ref={fold} render={<Button variant='outline' size='sm' />}>
                  {writing ? '접기' : '기록하기'}
                </CollapsibleTrigger>
              ) : null
            }
          >
            <ReadyBoard
              target={target}
              followUpClosed={followUpClosed}
              folded={!writing}
              onAdded={() => {
                if (!foldForm) return;
                // 누른 `저장`이 접히며 사라지므로 초점을 먼저 옮긴다. 남긴 기록은 바로 아래 첫 줄이 말한다.
                fold.current?.focus();
                setWriting(false);
              }}
              board={read.board}
              all={all}
              onAll={() => setAll(true)}
              showRetracted={showRetracted}
              onToggleRetracted={() => setShowRetracted((shown) => !shown)}
            />
          </NoteBoardFrame>
        </Collapsible>
      );
  }
}

function NoteBoardFrame({
  action = null,
  children
}: {
  readonly action?: React.ReactNode;
  readonly children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={HEADING_ID} className='@container/notes rounded-panel bg-panel'>
      <div className='flex min-h-13 items-center justify-between gap-3 px-3.5 pt-2'>
        <h2 id={HEADING_ID} tabIndex={-1} className='text-body font-bold outline-none'>
          연락 기록
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** 저장 칸을 편 채 서는 화면에서는 그 높이까지 잡아, 읽고 나서 아래 판이 밀리지 않게 한다. */
function NoteBoardSkeleton({ withForm }: { readonly withForm: boolean }) {
  return (
    <div className='grid gap-3 px-3.5 pb-4'>
      {withForm ? (
        <>
          <Skeleton className='h-15 w-52 max-w-full' />
          <Skeleton className='h-23 w-full' />
          <Skeleton className='h-29 w-full @max-[22rem]/notes:h-41' />
          <Skeleton className='h-10 w-15' />
        </>
      ) : (
        <Skeleton className='h-10 w-64 max-w-full' />
      )}
      <Skeleton className={withForm ? 'mt-3 h-8 w-full' : 'h-16 w-full'} />
    </div>
  );
}

type ReadyBoardProps = {
  readonly target: OperatorNoteTarget;
  readonly followUpClosed: boolean;
  readonly folded: boolean;
  readonly onAdded: () => void;
  readonly board: OperatorNoteBoardV1Response;
  readonly all: boolean;
  readonly onAll: () => void;
  readonly showRetracted: boolean;
  readonly onToggleRetracted: () => void;
};

function ReadyBoard({
  target,
  followUpClosed,
  folded,
  onAdded,
  board,
  all,
  onAll,
  showRetracted,
  onToggleRetracted
}: ReadyBoardProps) {
  const today = Temporal.PlainDate.from(board.today);
  const standing = followUpStanding(board.nextContactOn, today);
  const rows = all ? board.items : board.items.slice(0, FIRST_ROWS);

  return (
    <>
      <NoteForm
        target={target}
        followUpClosed={followUpClosed}
        standing={standing}
        today={today}
        folded={folded}
        onAdded={onAdded}
      />
      {board.items.length === 0 ? (
        <p className='border-t border-line px-3.5 py-3 text-body text-ink-3'>
          아직 연락 기록이 없어요
        </p>
      ) : (
        <ul aria-label='남긴 연락 기록'>
          {rows.map((note) => (
            <NoteRow
              key={note.noteId}
              target={target}
              note={note}
              today={today}
              headingId={HEADING_ID}
            />
          ))}
        </ul>
      )}
      {!all && board.items.length > FIRST_ROWS ? (
        <div className='px-3.5 pb-3'>
          <Button variant='outline' size='sm' onClick={onAll}>
            더 보기
          </Button>
        </div>
      ) : null}
      <RetractedNotes
        notes={board.retracted}
        today={today}
        shown={showRetracted}
        onToggle={onToggleRetracted}
      />
    </>
  );
}

function RetractedNotes({
  notes,
  today,
  shown,
  onToggle
}: {
  readonly notes: readonly OperatorRetractedNote[];
  readonly today: Temporal.PlainDate;
  readonly shown: boolean;
  readonly onToggle: () => void;
}) {
  if (notes.length === 0) return null;
  return (
    <div className='border-t border-line px-3.5 py-3'>
      <Button
        variant='ghost'
        size='sm'
        className='text-ink-2'
        aria-expanded={shown}
        aria-controls={shown ? RETRACTED_ID : undefined}
        onClick={onToggle}
      >
        숨긴 기록 {notes.length}건
      </Button>
      {shown ? (
        <ul id={RETRACTED_ID} className='grid gap-1 pt-2'>
          {notes.map((note) => (
            <li key={note.noteId} className='text-label text-ink-3 tabular-nums'>
              {retractedText(note, today)}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
