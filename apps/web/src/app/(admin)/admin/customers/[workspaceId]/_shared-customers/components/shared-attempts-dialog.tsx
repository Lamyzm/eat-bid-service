/**
 * @module 책임: 상대 한 줄의 `함께 넣은 공고 41건`을 누르면 그 자리에서 함께 넣은 공고(개찰일·기관·공고)를 창으로 연다(admin-ia README §5.2, #707).
 * 목록 머리에 기간과 계산 기준을 두고, 상한에 잘렸으면 몇 건 중 몇 건인지 말한다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import { useState } from 'react';

import type { OperatorSharedAttempt } from '@/api/operator';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@/shared/ui/dialog';
import { ReadFailure } from '@/shared/ui/empty-state';
import { Skeleton } from '@/shared/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { dateText } from '@/app/(admin)/admin/customers/_utils/present-customer';
import { kstDateOfText } from '@/app/(admin)/admin/customers/_utils/pass-dates';
import {
  BY_AREA_TEXT,
  windowText
} from '@/app/(admin)/admin/_shared-customers/utils/present-shared';
import { useSharedAttempts } from '../hooks/use-shared-attempts';

const HEAD = 'px-3 text-label font-medium text-ink-3';

interface SharedAttemptsDialogProps {
  readonly workspaceId: string;
  readonly registeredBusinessId: string;
  readonly counterpartWorkspaceId: string;
  /** 이 사업장(대상) 이름이다. */
  readonly businessName: string;
  readonly counterpartName: string;
  /** 한쪽이라도 넣을 지역으로 셌는지다. 그러면 함께 넣은 것이 아니라 겹친 것이라 제목이 그렇게 말한다(목록을 읽기 전부터). */
  readonly byArea: boolean;
  /** 단추 글 `함께 넣은 공고 41건`(넣을 지역이면 `겹치는 공고 41건`)이다. */
  readonly trigger: string;
  readonly today: Temporal.PlainDate;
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

export function SharedAttemptsDialog({
  workspaceId,
  registeredBusinessId,
  counterpartWorkspaceId,
  businessName,
  counterpartName,
  byArea,
  trigger,
  today
}: SharedAttemptsDialogProps) {
  const [open, setOpen] = useState(false);
  const read = useSharedAttempts({
    workspaceId,
    registeredBusinessId,
    counterpartWorkspaceId,
    open
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            variant='link'
            size='sm'
            className='h-10 justify-self-start px-0 font-semibold tabular-nums'
          />
        }
        aria-label={`${businessName} · ${counterpartName} · ${trigger} 보기`}
      >
        {trigger}
      </DialogTrigger>
      <DialogContent className='gap-4 sm:max-w-read'>
        <DialogHeader>
          <DialogTitle className='text-title font-bold'>
            {/* `두 곳이 겹치는 공고`는 두 곳이 서로 겹친다고 읽혀, 넣을 지역이면 주어 없이 두 이름을 잇는다. */}
            {byArea
              ? `${businessName} · ${counterpartName} 겹치는 공고`
              : `${businessName}, ${counterpartName} 두 곳이 함께 넣은 공고`}
          </DialogTitle>
          <DialogDescription className='text-label text-ink-3 tabular-nums'>
            {[
              ...(read.kind === 'ready'
                ? [windowText(read.list.window), `${read.list.total}건`]
                : []),
              ...(byArea ? [BY_AREA_TEXT] : []),
              '최근 개찰일 순'
            ].join(' · ')}
          </DialogDescription>
        </DialogHeader>
        <div className='max-h-[min(60vh,28rem)] overflow-y-auto overscroll-contain rounded-control border border-line'>
          {read.kind === 'reading' ? (
            <div className='grid gap-2 p-3'>
              <Skeleton className='h-6 w-full' />
              <Skeleton className='h-6 w-full' />
              <Skeleton className='h-6 w-full' />
            </div>
          ) : read.kind === 'failed' ? (
            <ReadFailure subject={byArea ? '겹치는 공고' : '함께 넣은 공고'} onRetry={read.retry} />
          ) : read.list.attempts.length === 0 ? (
            <p className='px-3 py-4 text-body text-ink-3'>
              {byArea ? '겹치는 공고가 없어요' : '함께 넣은 공고가 없어요'}
            </p>
          ) : (
            <AttemptRows attempts={read.list.attempts} today={today} />
          )}
        </div>
        {read.kind === 'ready' && read.list.total > read.list.attempts.length ? (
          <p className='text-label text-ink-3 tabular-nums'>
            {read.list.total}건 중 최근 {read.list.attempts.length}건
          </p>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
