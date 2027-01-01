/** @module 책임: 목록의 공고 한 줄 — 학교, 품목과 지역, 기초금액과 하한율, 사업장마다의 값 — 을 그린다. 학교 이름이 줄 전체를 누르는 단추이고, 고른 줄은 `aria-current`가 말한다. */
import { memo, type KeyboardEvent } from 'react';

import { Button } from '@/shared/ui/button';

import type { NoticeLine } from '@/app/(workspace)/work/_utils/present-notices';
import type { MarkShape } from '../utils/notice-marks';
import type { NoticeOwn } from '@/app/(workspace)/work/_utils/notice-own';
import { rowFacts } from '@/app/(workspace)/work/_utils/row-facts';
import { NoticeMarks } from './notice-marks';

/** 수백 줄이 서므로 고른 줄이 바뀔 때 두 줄만 다시 그린다. */
export const NoticeRow = memo(function NoticeRow({
  line,
  own,
  shape,
  selected,
  stop,
  onSelect,
  onMove
}: {
  readonly line: NoticeLine;
  readonly own: NoticeOwn;
  readonly shape: MarkShape;
  readonly selected: boolean;
  /** Tab으로 목록에 들어올 때 서는 줄이다. */
  readonly stop: boolean;
  readonly onSelect: (id: string, opened: boolean, keyboard: boolean) => void;
  readonly onMove: (event: KeyboardEvent<HTMLButtonElement>) => void;
}) {
  const { subject, brief, rest, base, floor } = rowFacts(line);
  return (
    <li data-slot='notice-row' data-selected={selected || undefined}>
      <div data-slot='notice-name'>
        <Button
          variant='ghost'
          interaction='quiet'
          data-notice={line.id}
          tabIndex={stop ? 0 : -1}
          aria-current={selected || undefined}
          onClick={(event) => onSelect(line.id, true, event.detail === 0)}
          onKeyDown={onMove}
        >
          {line.school}
        </Button>
        <p data-slot='notice-under'>
          <span data-wide>{subject},</span>
          <span data-narrow>{brief},</span>
          <span data-rest>{rest}</span>
        </p>
      </div>
      <p data-slot='notice-base'>
        <b>{base}</b>
        <span>{floor}</span>
      </p>
      <div data-slot='notice-marks'>
        <NoticeMarks own={own} shape={shape} />
      </div>
    </li>
  );
});
