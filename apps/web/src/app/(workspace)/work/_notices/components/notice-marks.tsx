/** @module 책임: 목록 줄의 사업장마다의 값을 사업장 수에 맞는 모양으로 그린다. 한 곳이면 값과 금액, 세 곳까지는 값 열, 그보다 많으면 작은 칸이다. */
import type { CSSProperties } from 'react';

import type { AbsentReason } from '@/entities/own-value/utils/own-value';
import { withoutPercent } from '@/shared/lib/number-format';
import { Skeleton } from '@/shared/ui/skeleton';

import {
  absentText,
  cellMarks,
  cellsPerRow,
  columnMarks,
  type ColumnMark,
  type MarkShape
} from '../utils/notice-marks';
import type { NoticeOwn, OwnLine } from '../utils/notice-own';
import { LockedPercent } from './locked-percent';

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
      return <p data-mark='none'>마감·취소</p>;
    case 'failed':
      return <p data-mark='none'>모름</p>;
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
          <ColumnValue mark={mark} />
        </li>
      ))}
    </ul>
  );
}

function markName({ face: { isEntered, main } }: ColumnMark): 'entered' | 'offer' | 'none' {
  if (isEntered) return 'entered';
  return main.kind === 'value' ? 'offer' : 'none';
}

/** 숫자 곁에 글을 다 적을 폭이 없다. 무엇의 값인지는 색과 목록 위의 범례가, 읽기 도구에는 숨은 글이 말한다. */
function ColumnValue({ mark: { face } }: { readonly mark: ColumnMark }) {
  const { main, isEntered } = face;
  switch (main.kind) {
    case 'unknown':
      return '넣음';
    case 'value':
      return (
        <>
          <span className='sr-only'>{isEntered ? '넣음 ' : '추천 '}</span>
          {withoutPercent(main.percent)}
        </>
      );
    case 'absent':
      return <Absent reason={main.reason} />;
  }
}

function Absent({ reason }: { readonly reason: AbsentReason }) {
  switch (reason) {
    case 'outside-pass':
      return <LockedPercent />;
    case 'not-offered':
      return (
        <>
          <span aria-hidden>–</span>
          <span className='sr-only'>{absentText(reason)}</span>
        </>
      );
    default:
      return absentText(reason);
  }
}

function OneValue({ mark }: { readonly mark: ColumnMark }) {
  const { face } = mark;
  const isLocked = face.main.kind === 'absent' && face.main.reason === 'outside-pass';
  return (
    <div data-slot='mark-one' data-mark={markName(mark)}>
      <p>
        <b>
          <ColumnValue mark={mark} />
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
