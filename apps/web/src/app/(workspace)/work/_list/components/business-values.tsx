/**
 * @module 책임: 공고 한 줄의 사업장 값 칸 — 값이 나오는 사업장마다의 값 칸과 `값 안 받는 곳 N곳`, 좁은 폭의 값 범위 한 줄 — 을 그린다.
 * 어느 사업장 칸을 둘지는 표시 모델(`present-business-values`)이 정했다.
 */
import { BidValueCell, ModelTag } from '@/entities/bid-value-cell/components/bid-value-cell';
import { ReasonTip } from '@/entities/bid-value-cell/components/reason-tip';
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';

import type {
  BusinessValuesView,
  FoldedEntry,
  NotReceivingEntry,
  RowValues
} from '../utils/present-business-values';

const DASH = 'shrink-0 font-normal text-ink-3';

/** 사업장 이름과 값 한 줄씩이다. 좁은 폭의 범위 한 줄이 눌러 여는 목록이다. */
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
          {/* 값 칸은 접지 않고 줄에 잇달아 둔다(시안 work.html). 칸 폭을 넘는 칸은 반쯤 잘리지 않고 칸째 다음 줄로 넘어가 눈에서
              숨고(낭독은 다 읽는다), `값 안 받는 곳 N곳`은 그 밖에 서서 늘 보인다. */}
          <span className='work-value-run'>
            {view.entries.map((entry) => (
              <BidValueCell
                key={entry.businessId}
                cell={entry.cell}
                name={entry.name}
                model={entry.model}
                className='work-value shrink-0'
              />
            ))}
          </span>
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
