/**
 * @module 책임: 목록 판의 머리다. 고른 지역·품목과 업체 수, 처음과 달라진 조건, 조건 서랍과 보기 고르기를 한 줄에 놓는다. 왼쪽 칸이 없는 폭에서는 이름이 지역·품목을
 * 고르는 단추가 된다(#1676).
 */
'use client';

import { useState, type ReactNode } from 'react';

import type { FirmListChange } from '@/app/(admin)/admin/firms/find/_utils/firm-list-search';
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/shared/ui/sheet';

import type { ChangedCondition } from '../utils/conditions';
import type { FindView } from '../utils/find-view';

const SHOWN_CONDITIONS = 2;

interface FindHeadProps {
  readonly view: FindView;
  /** 왼쪽 칸이 아예 없는 보기다. 넓은 화면에서도 이름을 눌러 지역·품목을 고른다. */
  readonly railHidden: boolean;
  /** 서랍에 넣을 지역·품목 목록이다. 고르면 서랍을 닫는다. */
  readonly renderPlaces: (onPicked: () => void) => ReactNode;
  /** 이름 옆에 적는 글이다. */
  readonly note: string | null;
  readonly changed: readonly ChangedCondition[];
  readonly onUndo: (undo: FirmListChange) => void;
  readonly conditions: ReactNode;
  readonly viewPicker: ReactNode;
}

export function FindHead({
  view,
  railHidden,
  renderPlaces,
  note,
  changed,
  onUndo,
  conditions,
  viewPicker
}: FindHeadProps) {
  const count = formatCount(view.listed.length, '곳');
  const placeName = view.place?.name ?? '전체';
  return (
    <div className='flex min-h-16 flex-wrap items-center gap-x-3 gap-y-2 py-2.5 ps-5 pe-4 @max-2xl/panel:px-4'>
      {/* 한 줄에 다 들어가지 않으면 글이 이름 아래로 내려간다. 좁은 판에서는 늘 맨 아랫줄이다. */}
      <div className='flex min-w-0 flex-1 basis-60 flex-wrap items-center gap-x-3 @max-2xl/panel:contents'>
        {view.searching ? (
          <h2 className='text-section font-extrabold tabular-nums'>찾은 업체 {count}</h2>
        ) : (
          <>
            <PlaceSheet
              name={placeName}
              count={count}
              renderPlaces={renderPlaces}
              className={railHidden ? undefined : '@4xl/find:hidden'}
            />
            {railHidden ? null : (
              <h2 className='hidden text-section font-extrabold tabular-nums @4xl/find:block'>
                {placeName} {count}
              </h2>
            )}
          </>
        )}
        {note === null ? null : (
          <p className='text-control text-ink-2 @max-2xl/panel:order-last @max-2xl/panel:basis-full'>
            {note}
          </p>
        )}
      </div>
      <div className='ms-auto flex flex-wrap items-center gap-2'>
        {changed.slice(0, SHOWN_CONDITIONS).map(({ id, label, undo }) => (
          <Button
            key={id}
            variant='chip-brand'
            size='md'
            className='h-11'
            aria-label={`${label} 해제`}
            onClick={() => onUndo(undo)}
          >
            {label}
            <Icons.close aria-hidden />
          </Button>
        ))}
        {changed.length > SHOWN_CONDITIONS ? (
          <span className='text-label text-ink-2'>외 {changed.length - SHOWN_CONDITIONS}개</span>
        ) : null}
        {conditions}
        <div className='max-md:hidden'>{viewPicker}</div>
      </div>
    </div>
  );
}

function PlaceSheet({
  name,
  count,
  renderPlaces,
  className
}: {
  readonly name: string;
  readonly count: string;
  readonly renderPlaces: (onPicked: () => void) => ReactNode;
  readonly className: string | undefined;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <h2 className={cn('max-w-full min-w-0', className)}>
        <SheetTrigger
          render={<Button variant='secondary' size='sm' />}
          className='h-auto min-h-11 max-w-full py-1 text-start text-section font-extrabold whitespace-normal tabular-nums'
        >
          <span className='min-w-0 break-keep wrap-anywhere'>
            {name} {count}
          </span>
          <Icons.chevronDown aria-hidden />
        </SheetTrigger>
      </h2>
      <SheetContent className='gap-3 overflow-y-auto bg-background p-5 data-[side=right]:w-full data-[side=right]:sm:max-w-md'>
        <SheetTitle className='text-section font-extrabold'>지역·품목 고르기</SheetTitle>
        <nav aria-label='지역·품목' className='rounded-panel bg-panel p-2'>
          {renderPlaces(() => setOpen(false))}
        </nav>
      </SheetContent>
    </Sheet>
  );
}
