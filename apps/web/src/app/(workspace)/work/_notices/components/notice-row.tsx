/**
 * @module 책임: 목록의 공고 한 줄 — 학교, 품목과 지역, 기초금액과 하한율, 사업장마다의 값 — 을 그린다. 학교 이름이 줄 전체를 누르는 단추이고, 고른 줄은
 * `aria-current`가 말한다. 첫 화면의 줄은 좁은 창에서 사업장마다의 값 대신 고른 사업장의 값, 금액, 복사를 보인다.
 */
import { memo, type KeyboardEvent } from 'react';

import { Button } from '@/shared/ui/button';

import { Comma } from '@/app/(workspace)/work/_components/comma';
import { FirmValue, type FirmCopy } from '@/app/(workspace)/work/_components/firm-value';
import type { NoticeLine } from '@/app/(workspace)/work/_utils/present-notices';
import type { MarkShape } from '../utils/notice-marks';
import type { NoticeOwn } from '@/app/(workspace)/work/_utils/notice-own';
import { viewedId, type ViewedFirm } from '../utils/viewed-firm';
import { rowFacts } from '@/app/(workspace)/work/_utils/row-facts';
import { NoticeMarks } from './notice-marks';

/** 수백 줄이 서므로 고른 줄이 바뀔 때 두 줄만 다시 그린다. */
export const NoticeRow = memo(function NoticeRow({
  line,
  own,
  shape,
  selected,
  stop,
  isLate,
  viewed,
  copied,
  onCopy,
  onSelect,
  onMove
}: FirmCopy & {
  readonly line: NoticeLine;
  readonly own: NoticeOwn;
  readonly shape: MarkShape;
  readonly selected: boolean;
  /** Tab으로 목록에 들어올 때 서는 줄이다. */
  readonly stop: boolean;
  /** 좁은 창에서 `더 보기`를 누르기 전에는 접어 두는 줄이다. */
  readonly isLate: boolean;
  /** 좁은 창에서 값을 보일 사업장이다. 좁은 창에서도 사업장마다의 값을 보이는 목록은 주지 않는다. */
  readonly viewed?: ViewedFirm;
  readonly onSelect: (id: string, opened: boolean, keyboard: boolean) => void;
  readonly onMove: (event: KeyboardEvent<HTMLButtonElement>) => void;
}) {
  const { subject, brief, rest, base, floor, rate } = rowFacts(line);
  return (
    <li
      data-slot='notice-row'
      data-selected={selected || undefined}
      data-late={isLate || undefined}
    >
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
        <p data-slot='notice-under' data-comma-line>
          <span data-wide>{subject}</span>
          <span data-narrow>{brief}</span>
          <span data-rest>
            <Comma />
            {rest}
          </span>
          {viewed === undefined ? null : (
            <span data-rate>
              <Comma />
              {rate}
            </span>
          )}
        </p>
      </div>
      <p data-slot='notice-base'>
        <b>{base}</b>
        <span>{floor}</span>
      </p>
      <div data-slot='notice-marks'>
        <NoticeMarks own={own} shape={shape} />
      </div>
      {viewed === undefined ? null : (
        <div data-slot='notice-firm'>
          <FirmValue
            line={line}
            own={own}
            businessId={viewedId(viewed)}
            floor={floor}
            copied={copied}
            onCopy={onCopy}
          />
        </div>
      )}
    </li>
  );
});
