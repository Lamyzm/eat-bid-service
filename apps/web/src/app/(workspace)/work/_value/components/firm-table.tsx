/**
 * @module 책임: 공고가 가로줄, 사업장이 세로줄인 표 — 머리의 사업장 단추, 마감 시각 묶음, 칸마다의 값 — 을 그린다. 머리의 사업장을 누르면 그 사업장의 공고만 보는 목록으로
 * 간다. 칸은 누르지 않는다.
 */
'use client';

import { memo, useId, type CSSProperties } from 'react';

import { ownFace } from '@/entities/own-value/utils/own-value';
import { RECOMMENDED_NAME } from '@/entities/value-method/utils/recommended-name';
import { formatCount, withoutPercent } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { SheetTable } from '@/shared/ui/expand-board/sheet-table';
import { Skeleton } from '@/shared/ui/skeleton';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { LeftNote } from '@/app/(workspace)/work/_components/left-note';
import { MoreNotices } from '@/app/(workspace)/work/_components/more-notices';
import { ValueMark } from '@/app/(workspace)/work/_components/value-mark';
import type { NoticeBusiness } from '@/app/(workspace)/work/_utils/businesses';
import { unreadText } from '@/app/(workspace)/work/_utils/absent-text';
import { markOf, type NoticeOwn, type OwnLine } from '@/app/(workspace)/work/_utils/notice-own';
import type { NoticeLine } from '@/app/(workspace)/work/_utils/present-notices';
import { rowFacts } from '@/app/(workspace)/work/_utils/row-facts';
import type { FirmBoard } from '../hooks/use-firm-board';
import { firmTableGroups, isFloorExcluded } from '../utils/present-firm-table';
import { SchoolLink } from './school-link';
import './firm-table.css';

export function FirmTable({
  board: { list, days, ownOf },
  firms,
  picked,
  names,
  onPick
}: {
  readonly board: FirmBoard;
  readonly firms: readonly NoticeBusiness[];
  /** 머리에서 고른 사업장이다. 공고 상세로 함께 넘긴다. */
  readonly picked: readonly string[];
  /** 사업장 단추가 모인 곳이다. 목록에서 돌아온 초점이 여기서 그 사업장을 찾는다. */
  readonly names: (element: HTMLElement | null) => void;
  readonly onPick: (businessId: string) => void;
}) {
  const hint = useId();
  const ids = firms.map(({ businessId }) => businessId);
  return (
    <>
      <div data-slot='firm-table' style={{ '--firms': firms.length } as CSSProperties}>
        <span id={hint} hidden>
          이 사업장의 공고만 보기
        </span>
        <SheetTable aria-label={`공고마다 사업장별 ${RECOMMENDED_NAME}과 넣은 값`}>
          <TableHeader>
            <TableRow ref={names}>
              <TableHead scope='col' className='bg-panel'>
                학교
              </TableHead>
              {firms.map(({ businessId, name, shortName }) => (
                <TableHead key={businessId} scope='col'>
                  <Button
                    variant='neutral'
                    interaction='quiet'
                    data-firm={businessId}
                    title={name}
                    aria-describedby={hint}
                    onClick={() => onPick(businessId)}
                  >
                    {shortName}
                  </Button>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          {firmTableGroups(days, list.today, ownOf, ids, list.more !== null).map(
            ({ key, title, closesAt, entered, lines }) => (
              <TableBody key={key}>
                <TableRow variant='group'>
                  <TableHead scope='rowgroup'>
                    <b>{title}</b>
                    {closesAt === null ? null : <LeftNote closesAt={closesAt} asOf={list.asOf} />}
                  </TableHead>
                  {ids.map((id, index) => (
                    <TableCell key={id} data-mark='entered'>
                      {entered?.[index] ? `넣음 ${formatCount(entered[index])}` : null}
                    </TableCell>
                  ))}
                </TableRow>
                {lines.map((line) => (
                  <FirmTableRow
                    key={line.id}
                    line={line}
                    own={ownOf(line.id)}
                    firms={firms}
                    picked={picked}
                  />
                ))}
              </TableBody>
            )
          )}
        </SheetTable>
      </div>
      <MoreNotices list={list} />
    </>
  );
}

/** 수백 줄에 사업장마다 칸이 선다. 공고와 값이 그대로면 다시 그리지 않는다. 다음 쪽이 오면 값을 새로 세워 앞의 줄도 다시 그린다. */
const FirmTableRow = memo(function FirmTableRow({
  line,
  own,
  firms,
  picked
}: {
  readonly line: NoticeLine;
  readonly own: NoticeOwn;
  readonly firms: readonly NoticeBusiness[];
  readonly picked: readonly string[];
}) {
  const { brief, floor } = rowFacts(line);
  return (
    <TableRow>
      <TableHead scope='row' className='bg-panel'>
        <span data-slot='firm-table-school'>
          <SchoolLink auctionId={line.id} school={line.school} businessIds={picked} />
          <small>{own.kind === 'ready' && isFloorExcluded(own.lines) ? floor : brief}</small>
        </span>
      </TableHead>
      <FirmCells own={own} firms={firms} />
    </TableRow>
  );
});

function FirmCells({
  own,
  firms
}: {
  readonly own: NoticeOwn;
  readonly firms: readonly NoticeBusiness[];
}) {
  switch (own.kind) {
    case 'waiting':
      return firms.map(({ businessId }) => (
        <TableCell key={businessId}>
          <Skeleton className='mx-auto h-4 w-12' />
        </TableCell>
      ));
    case 'gone':
    case 'failed':
      return (
        <TableCell colSpan={firms.length} data-mark='none'>
          {unreadText(own.kind)}
        </TableCell>
      );
    case 'ready':
      return own.lines.map((line) => <FirmCell key={line.businessId} line={line} />);
  }
}

function FirmCell({ line }: { readonly line: OwnLine }) {
  const face = ownFace(line.own, true);
  return (
    <TableCell data-mark={markOf(line)}>
      <ValueMark face={face} />
      {face.other === null ? null : <small>추천 {withoutPercent(face.other.percent)}</small>}
    </TableCell>
  );
}
