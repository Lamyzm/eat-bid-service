/**
 * @module 책임: 공고 한 줄의 사업장 값 칸 갈래 — 값 칸 줄(`ValueRun`)과 `값 안 받는 곳 N곳`, 값을 드리지 않는 공고의 `–`, 좁은 폭의 값 범위 한 줄 — 를 고른다.
 * 어느 사업장 칸을 둘지는 표시 모델(`present-business-values`)이 정했다.
 */
import { BidValueCell } from '@/entities/bid-value-cell/components/bid-value-cell';
import { ReasonTip } from '@/entities/bid-value-cell/components/reason-tip';
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';

import type {
  BusinessValuesView,
  NotReceivingEntry,
  RowValues
} from '../utils/present-business-values';
import { EntryList } from './entry-list';
import { ValueRun } from './value-run';

const DASH = 'shrink-0 font-normal text-ink-3';

/** 값 칸 뒤 `값 안 받는 곳 N곳`이다. 어느 사업장이 왜 빠졌는지는 팁과 숨은 글이 사업장마다 한 줄씩 말한다. */
function NotReceivingCount({ entries }: { readonly entries: readonly NotReceivingEntry[] }) {
  if (entries.length === 0) return null;
  return (
    <ReasonTip
      reason={entries.map((entry) => `${entry.name}: ${entry.reason}`).join('\n')}
      className={DASH}
    >
      값 안 받는 곳 {formatCount(entries.length, '곳')}
    </ReasonTip>
  );
}

function Entries({ view }: { readonly view: BusinessValuesView }) {
  switch (view.kind) {
    case 'values':
      return (
        <>
          <ValueRun
            entries={view.entries}
            all={view.all}
            withGray={view.notReceiving.length > 0}
          />
          <NotReceivingCount entries={view.notReceiving} />
        </>
      );
    case 'not-offered':
      return (
        <>
          <span className={DASH}>
            <span aria-hidden='true'>–</span>
            <span className='sr-only'>{view.reason}</span>
          </span>
          <NotReceivingCount entries={view.notReceiving} />
        </>
      );
    case 'not-receiving-only':
      return (
        <>
          {view.shown.map((entry) => (
            <BidValueCell
              key={entry.name}
              cell={{ kind: 'not-receiving', reason: entry.reason }}
              name={entry.name}
              className='work-value work-value-gray shrink-0'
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
