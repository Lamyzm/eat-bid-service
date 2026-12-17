/**
 * @module 책임: 이 지역에서 내 성적 판 — 사업장 고르기(전체 또는 한 곳, 주소 `biz`)와 넣은 사업장마다 한 줄(넣은 공고·낙찰·하한 위·하한미달) —
 * 을 그린다. 고른 사업장은 그림의 내 점도 함께 거른다. 계정 몫 자료는 이미 다 받아 두어 고르기는 서버를 다시 읽지 않는다.
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import { useState } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';
import { RadioGroup, RadioGroupChip } from '@/shared/ui/radio-group';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { useAreaBusiness } from '@/app/(workspace)/analysis/areas/[eligibilityAreaId]/_hooks/use-area-business';
import type {
  AreaBusiness,
  RecordView
} from '@/app/(workspace)/analysis/areas/[eligibilityAreaId]/_utils/present-mine';

const ALL = 'all';
const NOTE = 'py-2 text-table text-ink-3';

// 공용 사업장 고르기(`business-picker`)를 쓰지 않는 까닭: 그것은 값 받는 곳 하나를 고르는 칸이라 `사업장 전체`가 없다. 여기서는 성적을
// 거르는 도구라 전체가 기본이다(내 지역 탭 도구 줄의 사업장 고르기와 같은 꼴).
function BusinessChoice({
  businesses,
  current,
  onChange
}: {
  readonly businesses: readonly AreaBusiness[];
  readonly current: string | null;
  readonly onChange: (next: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const all = `사업장 전체 ${formatCount(businesses.length, '곳')}`;
  const label = businesses.find((business) => business.businessId === current)?.name ?? all;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        appearance='bare'
        render={<Button variant='chip' className='w-full justify-between' />}
      >
        <span className='truncate'>{label}</span>
      </PopoverTrigger>
      <PopoverContent variant='kit' align='start' className='w-72 p-1.5'>
        <RadioGroup
          aria-label='사업장'
          className='gap-0'
          value={current ?? ALL}
          onValueChange={(next) => onChange(String(next) === ALL ? null : String(next))}
        >
          {[{ businessId: ALL, name: all }, ...businesses].map((business) => (
            <RadioGroupChip
              key={business.businessId}
              value={business.businessId}
              onClick={() => setOpen(false)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') setOpen(false);
              }}
              className='h-row w-full justify-start rounded-row bg-transparent px-2.5 text-table font-semibold text-ink-1 hover:bg-press focus-visible:ring-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand data-checked:bg-press'
            >
              <span className='truncate'>{business.name}</span>
            </RadioGroupChip>
          ))}
        </RadioGroup>
      </PopoverContent>
    </Popover>
  );
}

export function AreaRecordPanel({
  businesses,
  record,
  periodLabel
}: {
  readonly businesses: readonly AreaBusiness[];
  readonly record: RecordView;
  /** 머리 오른쪽 기간 글 `지난 12달`이다 — 성적 숫자가 어느 기간인지 말한다. */
  readonly periodLabel: string;
}) {
  const { businessId, setBusinessId } = useAreaBusiness(
    businesses.map((business) => business.businessId)
  );
  if (businesses.length === 0) return null;
  const rows =
    record.kind === 'rows'
      ? record.rows.filter((row) => businessId === null || row.businessId === businessId)
      : [];
  return (
    <Card variant='kit' className='gap-2 p-4'>
      <h3 className='flex items-baseline justify-between gap-2 text-label font-bold text-ink-1'>
        이 지역에서 내 성적
        <span className='text-table font-medium text-ink-3'>{periodLabel}</span>
      </h3>
      {businesses.length > 1 ? (
        <BusinessChoice businesses={businesses} current={businessId} onChange={setBusinessId} />
      ) : null}
      {record.kind === 'unread' ? (
        <p className={NOTE}>{customerStateCopy('cell.read-failed', { subject: '성적' }).title}</p>
      ) : rows.length === 0 ? (
        <p className={NOTE}>이 조건에서 넣은 공고가 없어요</p>
      ) : (
        <div className='-mx-2 overflow-x-auto'>
          <Table density='kit'>
            <caption className='sr-only'>
              이 지역에 넣은 사업장마다 넣은 공고·낙찰·하한 위·하한미달 수
            </caption>
            <TableHeader>
              <TableRow>
                <TableHead scope='col'>사업장</TableHead>
                <TableHead scope='col' className='text-end'>
                  넣은<span className='sr-only'> 공고</span>
                </TableHead>
                <TableHead scope='col' className='text-end'>
                  낙찰
                </TableHead>
                <TableHead scope='col' className='text-end'>
                  하한 위
                </TableHead>
                <TableHead scope='col' className='text-end'>
                  <span className='sr-only'>하한</span>미달
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.businessId}>
                  <TableHead scope='row' title={row.name}>
                    <span className='block max-w-24 truncate'>{row.name}</span>
                  </TableHead>
                  <TableCell className='text-end tabular-nums'>{row.entered}</TableCell>
                  <TableCell className='text-end tabular-nums'>{row.won}</TableCell>
                  <TableCell className='text-end tabular-nums'>{row.above}</TableCell>
                  <TableCell
                    className={cn('text-end tabular-nums', row.under > 0 && 'text-danger')}
                  >
                    {row.under}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </Card>
  );
}
