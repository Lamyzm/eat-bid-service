/** @module 책임: 목록 줄의 사업장마다의 값을 사업장 수에 맞는 모양으로 그린다. 한 곳이면 값과 금액, 세 곳까지는 값 열, 그보다 많으면 작은 칸이다. */
import type { CSSProperties } from 'react';

import { Skeleton } from '@/shared/ui/skeleton';

import {
  cellMarks,
  cellsPerRow,
  columnMarks,
  type ColumnMark,
  type MarkShape
} from '../utils/notice-marks';
import { absentText, unreadText } from '@/app/(workspace)/work/_utils/absent-text';
import type { Mark, NoticeOwn, OwnLine } from '@/app/(workspace)/work/_utils/notice-own';
import { ValueMark } from '@/app/(workspace)/work/_components/value-mark';
import '@/app/(workspace)/work/_components/mark-legend.css';

export function NoticeMarks({
  own,
  shape
}: {
  readonly own: NoticeOwn;
  readonly shape: MarkShape;
}) {
  switch (own.kind) {
    case 'waiting':
      return <Skeleton className='h-5 w-full' />;
    case 'gone':
    case 'failed':
      return <p data-mark='none'>{unreadText(own.kind)}</p>;
    case 'ready':
      return <Marks lines={own.lines} shape={shape} />;
  }
}

function Marks({
  lines,
  shape
}: {
  readonly lines: readonly OwnLine[];
  readonly shape: MarkShape;
}) {
  if (shape === 'cells') return <Cells lines={lines} />;
  const columns = columnMarks(lines);
  if (columns.kind === 'absent') return <p data-mark='none'>{columns.text}</p>;
  const { marks } = columns;
  const [only] = marks;
  if (shape === 'one' && only !== undefined) return <OneValue mark={only} />;
  return (
    <ul data-slot='mark-columns'>
      {marks.map((mark) => (
        <li key={mark.key} data-mark={markName(mark)}>
          <span className='sr-only'>{mark.name} </span>
          <ValueMark face={mark.face} />
        </li>
      ))}
    </ul>
  );
}

function markName({ face: { isEntered, main } }: ColumnMark): Mark {
  if (isEntered) return 'entered';
  return main.kind === 'value' ? 'offer' : 'none';
}

function OneValue({ mark }: { readonly mark: ColumnMark }) {
  const { face } = mark;
  const isLocked = face.main.kind === 'absent' && face.main.reason === 'outside-pass';
  return (
    <div data-slot='mark-one' data-mark={markName(mark)}>
      <p>
        <b>
          <ValueMark face={face} />
        </b>
        {face.isEntered && face.main.kind === 'value' ? <span aria-hidden> 넣음</span> : null}
      </p>
      <span>{face.amount ?? (isLocked ? absentText('outside-pass') : null)}</span>
    </div>
  );
}

function Cells({ lines }: { readonly lines: readonly OwnLine[] }) {
  const { cells, note, spoken } = cellMarks(lines);
  return (
    <>
      <span
        aria-hidden
        data-slot='mark-cells'
        data-two-rows={cells.length > cellsPerRow(cells.length) || undefined}
        style={{ '--cells': cellsPerRow(cells.length) } as CSSProperties}
      >
        {cells.map(({ key, mark }) => (
          <i key={key} data-mark={mark} />
        ))}
      </span>
      {note === null ? null : (
        <p data-mark={note.isEntered ? 'entered' : 'none'} data-slot='mark-note'>
          {note.text}
        </p>
      )}
      {spoken === '' ? null : <span className='sr-only'>{spoken}</span>}
    </>
  );
}
