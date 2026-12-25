/** @module 책임: 공통 shadcn 표의 구조·접근성과 두 밀도(옛 기본·부품판 `kit`)의 시각 규칙을 제공한다. */
'use client';

import * as React from 'react';

import { cn } from '@/shared/lib/cn';

/**
 * 표 밀도다. `kit`은 부품판(2026-12-14) 표 — 줄 40·머리 36·줄 사이 1px·hover 면 양 끝 반경 8·글 13 — 이고 새 화면이 쓴다.
 * `default`는 옛 화면 표이며 그 화면을 다시 지을 때까지 그대로 둔다. 갈래를 표 하나에 한 번만 주면 줄·칸이 따라오도록 context로 내린다 —
 * 칸마다 갈래를 받게 하면 한 칸만 빠뜨려도 줄 높이가 어긋난다.
 */
export type TableDensity = 'default' | 'kit';
type TableSection = 'head' | 'body' | 'foot';
type TableRowVariant = 'default' | 'group';

const DensityContext = React.createContext<TableDensity>('default');
const SectionContext = React.createContext<TableSection>('body');
const RowVariantContext = React.createContext<TableRowVariant>('default');

function Table({
  className,
  density = 'default',
  ...props
}: React.ComponentProps<'table'> & { readonly density?: TableDensity }) {
  const kit = density === 'kit';
  return (
    <DensityContext value={density}>
      <div
        data-slot='table-container'
        // kit 표는 좁은 폭에서 열을 숨기고 첫 칸 둘째 줄을 보이는 일을 표 폭 질의(`@container/table`)로 한다(09 §9.1 규칙 7).
        className={cn('relative w-full overflow-x-auto', kit && '@container/table')}
      >
        <table
          data-slot='table'
          data-density={density}
          className={cn(
            kit
              ? // 칸 hover 면의 반경이 보이려면 줄 사이 선을 칸이 가져야 한다 — 겹친 테두리(collapse)는 반경을 그리지 않는다.
                'w-full border-separate border-spacing-0 text-table tabular-nums'
              : 'w-full caption-bottom text-sm',
            className
          )}
          {...props}
        />
      </div>
    </DensityContext>
  );
}

function TableHeader({ className, ...props }: React.ComponentProps<'thead'>) {
  const kit = React.use(DensityContext) === 'kit';
  return (
    <SectionContext value='head'>
      <thead
        data-slot='table-header'
        className={cn(!kit && '[&_tr]:border-b', className)}
        {...props}
      />
    </SectionContext>
  );
}

function TableBody({ className, ...props }: React.ComponentProps<'tbody'>) {
  const kit = React.use(DensityContext) === 'kit';
  return (
    <SectionContext value='body'>
      <tbody
        data-slot='table-body'
        className={cn(!kit && '[&>tr:last-child]:border-0', className)}
        {...props}
      />
    </SectionContext>
  );
}

function TableFooter({ className, ...props }: React.ComponentProps<'tfoot'>) {
  const kit = React.use(DensityContext) === 'kit';
  return (
    <SectionContext value='foot'>
      <tfoot
        data-slot='table-footer'
        className={cn(
          kit ? 'border-t border-line' : 'border-t bg-muted/50 font-medium [&>tr]:last:border-b-0',
          className
        )}
        {...props}
      />
    </SectionContext>
  );
}

/**
 * `variant="group"`은 표 안 묶음 머리 줄(하한선 나눔·날 묶음)이다. 안에는 `TableHead scope="rowgroup"` 한 칸을 둔다 —
 * 낭독기가 아래 줄들을 그 묶음에 속한 줄로 읽는다.
 */
function TableRow({
  className,
  variant = 'default',
  ...props
}: React.ComponentProps<'tr'> & { readonly variant?: TableRowVariant }) {
  const kit = React.use(DensityContext) === 'kit';
  return (
    <RowVariantContext value={variant}>
      <tr
        data-slot='table-row'
        data-variant={variant}
        className={cn(
          kit
            ? 'group/row'
            : 'border-b transition-colors hover:bg-muted/50 has-aria-expanded:bg-muted/50 data-[state=selected]:bg-muted',
          className
        )}
        {...props}
      />
    </RowVariantContext>
  );
}

// kit 칸 공통: 숫자 열이 기본이라 오른쪽 맞춤, 첫 칸만 왼쪽·안쪽 12. 글 열은 화면이 `text-left`를 더한다.
const KIT_CELL =
  'h-row px-cell text-right align-middle whitespace-nowrap border-b border-line first:pl-cell-first first:text-left';
// hover 면은 칸마다 칠하고 양 끝 칸만 둥글린다 — 줄(tr)은 반경을 그리지 않는다. `group-hover`는 hover 되는 기기에서만 붙는다.
const KIT_ROW_HOVER =
  'group-hover/row:bg-press group-hover/row:first:rounded-l-row group-hover/row:last:rounded-r-row';
const KIT_GROUP_CELL =
  'h-row-group px-cell text-left align-middle text-label font-bold whitespace-nowrap text-ink-1 border-b border-line first:pl-cell-first';

function useKitCellClass(kind: 'head' | 'cell'): string | null {
  const density = React.use(DensityContext);
  const section = React.use(SectionContext);
  const rowVariant = React.use(RowVariantContext);
  if (density !== 'kit') return null;
  if (rowVariant === 'group') return KIT_GROUP_CELL;
  if (section === 'head') return cn(KIT_CELL, 'h-row-head border-b-0 font-normal text-ink-3');
  // 꼬리 줄(합계)은 hover 면 없이 굵게 둔다 — 누를 줄이 아니다.
  if (section === 'foot') return cn(KIT_CELL, 'border-b-0 font-semibold text-ink-1');
  // 몸의 머리 칸(`scope="row"`, 학교·업체 이름)은 이름 굵기 600, 나머지 칸은 숫자 굵기 500이다.
  return cn(
    KIT_CELL,
    KIT_ROW_HOVER,
    kind === 'head' ? 'font-semibold text-ink-1' : 'font-medium text-ink-1'
  );
}

function TableHead({ className, ...props }: React.ComponentProps<'th'>) {
  const kitClass = useKitCellClass('head');
  return (
    <th
      data-slot='table-head'
      className={cn(
        kitClass ??
          'h-10 px-2 text-left align-middle font-medium whitespace-nowrap text-foreground [&:has([role=checkbox])]:pr-0',
        className
      )}
      {...props}
    />
  );
}

function TableCell({ className, ...props }: React.ComponentProps<'td'>) {
  const kitClass = useKitCellClass('cell');
  return (
    <td
      data-slot='table-cell'
      className={cn(
        kitClass ?? 'p-2 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0',
        className
      )}
      {...props}
    />
  );
}

/**
 * 첫 칸 둘째 줄(회색 13)이다. 좁은 폭에서 숨긴 열의 값(품목·기초금액)을 같은 `<table>` 안에 보이려고 둔다 — 표와 두 줄 목록을
 * 따로 그리지 않는다(09 §9.1 규칙 7). 언제 보일지는 화면이 표 폭 질의(`@container/table`)로 정한다.
 */
function TableCellSub({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot='table-cell-sub'
      className={cn('block text-table font-normal whitespace-normal text-ink-3', className)}
      {...props}
    />
  );
}

function TableCaption({ className, ...props }: React.ComponentProps<'caption'>) {
  return (
    <caption
      data-slot='table-caption'
      className={cn('mt-4 text-sm text-muted-foreground', className)}
      {...props}
    />
  );
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCellSub,
  TableCaption
};
