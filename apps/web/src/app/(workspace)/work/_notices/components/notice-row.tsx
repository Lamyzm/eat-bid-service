/** @module 책임: 표의 공고 한 줄을 그린다. 학교 이름이 줄 전체를 누르는 단추이고, 고른 줄은 `aria-current`가 말한다. */
import { memo } from 'react';

import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { TableCell, TableHead, TableRow } from '@/shared/ui/table';

import type { NoticeValueRead } from '../hooks/use-notice-values';
import type { NoticeLine } from '@/app/(workspace)/work/_utils/present-notices';
import { OpenValueLink } from './open-value-link';
import { NoticeValue } from './value-cell';

interface NoticeRowProps {
  readonly line: NoticeLine;
  readonly value: NoticeValueRead;
  /** 이 줄에 `전국 값` 이름표를 단다. */
  readonly marked: boolean;
  /** 넣은 것을 확인한 공고다. 거짓은 넣지 않은 것이 아니라 모르는 것이라 줄에 아무 말도 적지 않는다. */
  readonly entered: boolean;
  readonly selected: boolean;
  /** Tab으로 표에 들어올 때 서는 줄이다. */
  readonly stop: boolean;
  readonly onSelect: (id: string, opened: boolean, keyboard: boolean) => void;
}

/** 수백 줄이 서므로 고른 줄이 바뀔 때 두 줄만 다시 그린다. */
export const NoticeRow = memo(function NoticeRow({
  line,
  value,
  marked,
  entered,
  selected,
  stop,
  onSelect
}: NoticeRowProps) {
  return (
    <TableRow data-slot='notice-row' data-selected={selected || undefined}>
      <TableCell data-column='time'>{line.time}</TableCell>
      <TableHead scope='row' data-column='school' className='text-left'>
        <Button
          variant='ghost'
          interaction='quiet'
          data-notice={line.id}
          tabIndex={stop ? 0 : -1}
          aria-current={selected || undefined}
          onClick={(event) => onSelect(line.id, true, event.detail === 0)}
        >
          {line.school}
        </Button>
        <span data-slot='notice-under'>
          <span data-slot='notice-subject'>{line.subject}</span>
          {/* 휴대폰에서는 기초금액 열을 접고 여기에 적는다. */}
          <span data-slot='notice-base'>{line.baseAmount}</span>
          {/* 늦게 읽혀도 품목 글이 옆으로 밀리지 않게 맨 뒤에 두고, 높이는 옆 글의 줄에 맞춘다. 고르거나 가리킨 줄은 바탕이
              표지와 같은 색이라 표지를 흰 바탕으로 바꾼다. */}
          {entered ? (
            <Badge
              variant='kit'
              data-slot='notice-entered'
              className='h-4.5 in-data-selected:bg-panel in-[tr:hover]:bg-panel'
            >
              넣음
            </Badge>
          ) : null}
        </span>
      </TableHead>
      <TableCell data-column='area' className='text-left'>
        <div>
          <span>{line.areas}</span>
          {line.change === null ? null : <Badge variant='caution'>{line.change}</Badge>}
        </div>
      </TableCell>
      <TableCell data-column='floor'>{line.floorRate}</TableCell>
      <TableCell data-column='base'>{line.baseAmount}</TableCell>
      <TableCell data-column='value'>
        <NoticeValue
          read={value}
          marked={marked}
          open={
            <OpenValueLink
              auctionId={line.id}
              school={line.school}
              tabIndex={stop ? 0 : -1}
              className='in-data-selected:bg-panel in-data-selected:hover:bg-(--eb-tile-teal)'
            />
          }
        />
      </TableCell>
    </TableRow>
  );
});
