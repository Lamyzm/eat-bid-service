/**
 * @module 책임: 상대 한 줄의 `함께 넣은 공고 41건`을 누르면 그 자리에서 함께 넣은 공고(개찰일·기관·공고)를 창으로 연다(admin-ia README §5.2, #707).
 * 고객 화면 사업장 줄과 업체 한 곳 화면(#712)이 같은 창을 쓴다.
 * 목록 머리에 기간과 계산 기준을 두고, 상한에 잘렸으면 몇 건 중 몇 건인지 말한다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import { useState } from 'react';

import type { OperatorSharedAttempt } from '@/api/operator';
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import {
  AppDialog,
  AppDialogBody,
  AppDialogClose,
  AppDialogDescription,
  AppDialogFooter,
  AppDialogHeader,
  AppDialogTitle
} from '@/shared/ui/app-dialog';
import { ReadFailure } from '@/shared/ui/empty-state';
import { Skeleton } from '@/shared/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { dateText } from '@/app/(admin)/admin/_utils/operator-text';
import { kstDateOfText } from '@/app/(admin)/admin/_utils/pass-dates';
import type { OperatorSharedAttemptsSource } from '@/api/operator';
import { useSharedAttempts, type SharedAttemptsState } from '../hooks/use-shared-attempts';
import { BY_AREA_TEXT, windowText } from '../utils/present-shared';

const HEAD = 'px-3 text-label font-medium text-ink-3';

interface SharedAttemptsDialogProps {
  readonly source: OperatorSharedAttemptsSource;
  readonly counterpartWorkspaceId: string;
  /** 대상(사업장이나 업체) 이름이다. */
  readonly businessName: string;
  readonly counterpartName: string;
  /** 한쪽이라도 넣을 지역으로 셌는지다. 그러면 함께 넣은 것이 아니라 겹친 것이라 제목이 그렇게 말한다(목록을 읽기 전부터). */
  readonly byArea: boolean;
  /** 단추 글 `함께 넣은 공고 41건`(넣을 지역이면 `겹치는 공고 41건`)이다. */
  readonly trigger: string;
  /** 상대 쪽 비율(`이용 중 · 투찰 60건 중 41건(68%)`)이다. 부르는 줄이 이미 말하면 비운다. */
  readonly theirs?: string;
  readonly today: Temporal.PlainDate;
  /** 단추의 높이만 부르는 줄에 맞춘다. */
  readonly className?: string;
}

function AttemptRows({
  attempts,
  today
}: {
  readonly attempts: readonly OperatorSharedAttempt[];
  readonly today: Temporal.PlainDate;
}) {
  return (
    <Table className='text-body'>
      <TableHeader className='sticky top-0 bg-panel'>
        <TableRow className='hover:bg-transparent'>
          <TableHead scope='col' className={HEAD}>
            개찰일
          </TableHead>
          <TableHead scope='col' className={HEAD}>
            기관
          </TableHead>
          <TableHead scope='col' className={HEAD}>
            공고
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {attempts.map((attempt) => (
          <TableRow key={attempt.auctionAttemptId} className='border-line'>
            <TableCell className='px-3 whitespace-nowrap tabular-nums'>
              {dateText(kstDateOfText(attempt.openedAt), today)}
            </TableCell>
            <TableCell className='px-3'>{attempt.organizationLabel ?? '기관 모름'}</TableCell>
            <TableCell className='px-3'>
              <span className='line-clamp-2'>{attempt.title ?? '공고명 모름'}</span>
              {attempt.displayBidNo === null ? null : (
                <span className='block text-label text-ink-3 tabular-nums'>
                  {attempt.displayBidNo}
                </span>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** 목록 자리는 읽는 중·못 읽음·없음·표 가운데 하나다. 넣을 지역 기준이면 `함께 넣은`이 아니라 `겹치는` 공고라고 말한다. */
function AttemptsBody({
  read,
  byArea,
  today
}: {
  readonly read: SharedAttemptsState;
  readonly byArea: boolean;
  readonly today: Temporal.PlainDate;
}) {
  switch (read.kind) {
    case 'reading':
      return (
        <div className='grid gap-2 p-3'>
          <Skeleton className='h-6 w-full' />
          <Skeleton className='h-6 w-full' />
          <Skeleton className='h-6 w-full' />
        </div>
      );
    case 'failed':
      return (
        <ReadFailure subject={byArea ? '겹치는 공고' : '함께 넣은 공고'} onRetry={read.retry} />
      );
    case 'ready':
      if (read.list.attempts.length === 0) {
        return (
          <p className='px-3 py-4 text-body text-ink-3'>
            {byArea ? '겹치는 공고가 없어요' : '함께 넣은 공고가 없어요'}
          </p>
        );
      }
      return <AttemptRows attempts={read.list.attempts} today={today} />;
  }
}

export function SharedAttemptsDialog({
  source,
  counterpartWorkspaceId,
  businessName,
  counterpartName,
  byArea,
  trigger,
  theirs,
  today,
  className
}: SharedAttemptsDialogProps) {
  const [open, setOpen] = useState(false);
  const read = useSharedAttempts({ source, counterpartWorkspaceId, open });
  return (
    <AppDialog
      variant='long'
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button
          variant='link'
          size='sm'
          className={cn('h-10 justify-self-start px-0 font-semibold tabular-nums', className)}
          aria-label={`${businessName} · ${counterpartName} · ${trigger} 보기`}
        >
          {trigger}
        </Button>
      }
    >
      <AppDialogHeader>
        <AppDialogTitle>
          {/* `두 곳이 겹치는 공고`는 두 곳이 서로 겹친다고 읽혀, 넣을 지역이면 주어 없이 두 이름을 잇는다. */}
          {byArea
            ? `${businessName} · ${counterpartName} 겹치는 공고`
            : `${businessName}, ${counterpartName} 두 곳이 함께 넣은 공고`}
        </AppDialogTitle>
        {theirs === undefined ? null : (
          <p className='text-body text-ink-2 tabular-nums'>
            <b className='text-ink-1'>{counterpartName}</b> {theirs}
          </p>
        )}
        <AppDialogDescription className='text-label text-ink-3 tabular-nums'>
          {[
            ...(read.kind === 'ready'
              ? [windowText(read.list.window), formatCount(read.list.total)]
              : []),
            ...(byArea ? [BY_AREA_TEXT] : []),
            '최근 개찰일 순'
          ].join(' · ')}
        </AppDialogDescription>
      </AppDialogHeader>
      <AppDialogBody>
        {/* 목록은 창 본문이 굴린다. 안에 높이 한도를 또 두면 스크롤이 둘이 된다. */}
        <div className='rounded-control border border-line'>
          <AttemptsBody read={read} byArea={byArea} today={today} />
        </div>
        {read.kind === 'ready' && read.list.total > read.list.attempts.length ? (
          <p className='text-label text-ink-3 tabular-nums'>
            {formatCount(read.list.total)} 중 최근 {formatCount(read.list.attempts.length)}
          </p>
        ) : null}
      </AppDialogBody>
      {/* 읽기만 하는 창이라 단추는 닫기 하나다. 머리의 X를 두지 않으므로 바닥에 둔다. */}
      <AppDialogFooter>
        <AppDialogClose />
      </AppDialogFooter>
    </AppDialog>
  );
}
