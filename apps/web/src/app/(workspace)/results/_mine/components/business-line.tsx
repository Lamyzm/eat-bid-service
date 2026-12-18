/**
 * @module 책임: 공고 줄 아래 사업장 한 줄 — 이름표 칩(사업장·내 값), 결과 말과 그 기준의 차이, 그때 보인 eatbid 값과 같게/다르게 넣음 —
 * 을 그린다(시안 R3 `.bl`). 사업장 하나를 고르면 이름표 없이 내 값이 크게 선다.
 */
import { cn } from '@/shared/lib/cn';

import { shortFirmName } from '@/app/(workspace)/results/_utils/present-results-businesses';

import type { BusinessLineView, ThenValueView } from '../utils/present-auction';

const THEN_LABEL = '그때 보인 eatbid 값';

export function BusinessLine({
  line,
  one,
  showThen
}: {
  readonly line: BusinessLineView;
  readonly one: boolean;
  readonly showThen: boolean;
}) {
  const under = line.result === 'below-floor';
  const word = (
    <span className={cn(line.result === 'won' ? 'font-medium text-brand-strong' : 'text-ink-2')}>
      {line.resultText}
    </span>
  );
  if (one)
    return (
      <div className='flex flex-wrap items-center gap-x-4 gap-y-1 text-label'>
        {line.mine === '–' ? null : (
          <span
            className={cn(
              'inline-block rounded-control bg-press px-3 py-0.5 text-title font-medium tracking-tight tabular-nums group-hover/row:bg-panel',
              under && 'text-ink-2'
            )}
          >
            {line.mine}
          </span>
        )}
        {word}
        <Gap line={line} />
        {showThen ? <Then view={line.thenValue} /> : null}
      </div>
    );
  return (
    <div className='ledger-line text-label'>
      <span
        title={line.name}
        className='ledger-chip relative z-1 inline-flex h-8 min-w-0 items-baseline justify-between gap-3 rounded-row bg-press px-2.5 leading-8 whitespace-nowrap group-hover/row:bg-panel'
      >
        <span className='min-w-0 truncate text-ink-2'>
          <span aria-hidden='true'>{shortFirmName(line.name)}</span>
          <span className='sr-only'>{line.name}</span>
        </span>
        <span className={cn('tabular-nums', under ? 'text-ink-2' : 'font-medium text-ink-1')}>
          {line.mine}
        </span>
      </span>
      <span className='flex flex-wrap items-baseline gap-x-2.5 gap-y-1'>
        {word}
        <Gap line={line} />
      </span>
      {showThen ? <Then view={line.thenValue} /> : null}
    </div>
  );
}

/** 차이 글은 기준 이름을 늘 붙인다: 하한 위 = 낙찰과 차이, 하한미달 = 하한보다 아래. */
function Gap({ line }: { readonly line: BusinessLineView }) {
  if (line.gap === null) return null;
  if (line.gap.kind === 'floor')
    return (
      <span className='whitespace-nowrap text-ink-1 tabular-nums'>
        하한보다 {line.gap.text} 아래
      </span>
    );
  return (
    <span className='whitespace-nowrap text-ink-1 tabular-nums'>
      <span className='text-ink-3'>낙찰과 차이</span> {line.gap.text}
    </span>
  );
}

function Then({ view }: { readonly view: ThenValueView }) {
  if (view.kind === 'none')
    return (
      <span
        data-slot='ledger-then'
        data-none=''
        className='relative z-1 flex items-baseline gap-2 text-ink-2'
      >
        <span className='text-ink-3'>{THEN_LABEL}</span>
        <span aria-hidden='true' title={view.reason} className='text-ink-3'>
          –
        </span>
        <span className='sr-only'>{view.reason}</span>
      </span>
    );
  return (
    <span
      data-slot='ledger-then'
      className='flex flex-wrap items-baseline gap-x-2 gap-y-1 text-ink-2 tabular-nums'
    >
      <span className='text-ink-3'>{THEN_LABEL}</span>
      <span className='text-ink-1'>{view.rate}</span>
      {view.compare === null ? null : view.compare.kind === 'same' ? (
        // 같게/다르게의 주어는 사장님이다(확장이 값을 채우는 일과 섞이지 않게).
        <span title='내가 eatbid 값과 같게 넣음' className='font-medium text-ink-1'>
          같게 넣음
        </span>
      ) : (
        <span title='내가 eatbid 값과 다르게 넣음'>다르게 넣음 · {view.compare.gap}</span>
      )}
    </span>
  );
}
