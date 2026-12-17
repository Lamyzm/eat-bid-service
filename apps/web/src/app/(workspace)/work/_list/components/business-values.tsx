/**
 * @module 책임: 공고 한 줄의 사업장 값 칸 — 값이 나오는 사업장마다의 값 칸과 눌러 여는 `N곳 더보기`, 좁은 폭의 값 범위 한 줄 — 을 그린다.
 * 어느 사업장 칸을 둘지는 표시 모델(`present-business-values`)이 정했다.
 */
import { BidValueCell, ModelTag } from '@/entities/bid-value-cell/components/bid-value-cell';
import { cn } from '@/shared/lib/cn';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';

import type { BusinessValuesView, FoldedEntry, RowValues } from '../utils/present-business-values';

const DASH = 'shrink-0 font-normal text-ink-3';

/** 칸을 k개 둘 때 서는 `N곳 더보기`이 맡는 칸 폭 단계다. 칸이 k개뿐이면 더 넓은 단계도 그 `N곳 더보기`이 맡는다. */
const FOLD_TIERS = [1, 2, 3] as const;

function foldClass(shown: number, total: number): string {
  return FOLD_TIERS.filter((tier) => Math.min(tier, total) === shown)
    .map((tier) => `work-fold-at-${tier}`)
    .join(' ');
}

/** 사업장 이름과 값 한 줄씩이다. 접은 칸과 좁은 폭의 범위 한 줄이 눌러 여는 목록이다. */
function EntryList({ entries }: { readonly entries: readonly FoldedEntry[] }) {
  return (
    <ul className='grid max-w-80 gap-1'>
      {entries.map((entry) => (
        <li key={entry.name} className='flex min-w-0 items-baseline justify-between gap-3'>
          <span className='min-w-0 break-keep text-ink-2'>{entry.name}</span>
          <span className='inline-flex shrink-0 items-center gap-1.5'>
            <span className='font-semibold text-ink-1 tabular-nums'>{entry.text}</span>
            {entry.model === null ? null : <ModelTag name={entry.model} />}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * 칸에 두지 못한 값이 나오는 사업장이다. 마우스만 닿는 팁이 아니라 단추라서 키보드·터치로도 열어 사업장마다의 값을 읽는다(03 §3.5 `+N곳 더`).
 */
function FoldedValues({
  entries,
  className
}: {
  readonly entries: readonly FoldedEntry[];
  readonly className: string;
}) {
  if (entries.length === 0) return null;
  return (
    <Popover>
      <PopoverTrigger
        appearance='bare'
        className={cn(
          'inline-flex h-chip shrink-0 items-center gap-0.5 rounded-chip px-1 text-label font-semibold whitespace-nowrap text-ink-2 hover:text-ink-1',
          className
        )}
      >
        {entries.length}곳 더보기
      </PopoverTrigger>
      <PopoverContent variant='kit' align='end' aria-label='사업장마다의 값'>
        <EntryList entries={entries} />
      </PopoverContent>
    </Popover>
  );
}

function Entries({ view }: { readonly view: BusinessValuesView }) {
  switch (view.kind) {
    case 'values':
      return (
        <>
          {/* 칸 폭 단계(work-list.css)마다 둘째·셋째 칸을 숨기고 그 단계의 `N곳 더보기` 하나만 세운다. 이름은 여섯 글자 폭 아래로 줄지 않는다. */}
          {view.entries.map((entry, index) => (
            <BidValueCell
              key={entry.businessId}
              cell={entry.cell}
              name={entry.name}
              model={entry.model}
              className={cn(
                'work-value min-w-0 flex-auto',
                index > 0 && `work-value-from-${index + 1}`
              )}
            />
          ))}
          {view.folds.map((fold, index) => (
            <FoldedValues
              key={index}
              entries={fold}
              className={cn('work-fold', foldClass(index + 1, view.entries.length))}
            />
          ))}
        </>
      );
    case 'not-offered':
      return (
        <span className={DASH}>
          <span aria-hidden='true'>–</span>
          <span className='sr-only'>{view.reason}</span>
        </span>
      );
    case 'not-receiving-only':
      return (
        <>
          {view.shown.map((entry) => (
            <BidValueCell
              key={entry.name}
              cell={{ kind: 'not-receiving', reason: entry.reason }}
              name={entry.name}
              className='min-w-0 shrink'
            />
          ))}
          {view.more === 0 ? null : <span className={DASH}>외 {view.more}곳</span>}
        </>
      );
    case 'none':
      return (
        <span className={DASH}>
          <span aria-hidden='true'>–</span>
          <span className='sr-only'>값을 받을 사업장 없음</span>
        </span>
      );
  }
}

/**
 * 좁은 폭의 값 범위 한 줄이다. 값이 나오는 사업장이 둘 이상이면 옆 꺾쇠 단추로 사업장마다의 값을 연다. 글은 단추 밖 한 줄 글로 두어 칸 폭 계산이
 * 넓은 폭의 칸과 같게 글 길이를 따른다.
 */
function NarrowValues({ values }: { readonly values: RowValues }) {
  const view = values.view;
  // 여는 목록이 있으면 `계산 전 N곳`은 그 목록이 사업장마다 말한다. 줄에서 빼 학교 이름 자리를 남긴다.
  const opens = view.kind === 'values' && view.all.length >= 2;
  return (
    <span
      className={cn(
        'work-values-narrow text-label tabular-nums',
        values.summary.dim ? 'font-normal text-ink-3' : 'font-semibold text-brand-strong'
      )}
    >
      {values.summary.text}
      {values.summary.rest === null || opens ? null : (
        <span className='font-normal text-ink-3'> · {values.summary.rest}</span>
      )}
      {!opens || view.kind !== 'values' ? null : (
        <Popover>
          <PopoverTrigger
            appearance='bare'
            aria-label={`사업장 ${view.all.length}곳 값 전체 보기`}
            className='ml-0.5 inline-flex size-6 items-center justify-center rounded-chip align-middle text-ink-3 hover:text-ink-1'
          />
          <PopoverContent variant='kit' align='end' aria-label='사업장마다의 값'>
            <EntryList entries={view.all} />
          </PopoverContent>
        </Popover>
      )}
    </span>
  );
}

export function BusinessValues({ values }: { readonly values: RowValues }) {
  return (
    <>
      <span className='work-values-wide flex min-w-0 items-center gap-x-2.5 overflow-hidden'>
        <Entries view={values.view} />
      </span>
      {/* 좁은 폭(400)은 사업장 칸을 늘어놓을 자리가 없어 값 범위 한 줄로 줄인다. 넓은 폭에서는 숨겨 두 번 읽히지 않는다. */}
      <NarrowValues values={values} />
    </>
  );
}
