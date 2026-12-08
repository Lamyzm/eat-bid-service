/**
 * @module 책임: 심화 분석의 고르개 셋(지역·기간·사업장)을 주소 링크로 그린다. 고르면 주소가 바뀌고 서버가 그 조건으로 다시 읽는다 — 화면
 * 안에서 숫자를 따로 다시 세지 않는다.
 */
import Link from 'next/link';

import type { AnalysisPickers, PickOption } from '../load-analysis-page';

const SEGMENT =
  'inline-flex h-9 min-w-14 items-center justify-center rounded-chip px-3 text-label font-semibold text-ink-2 hover:text-ink-1 aria-[current=true]:bg-panel aria-[current=true]:font-bold aria-[current=true]:text-ink-1';

export function PickGroup({
  label,
  options
}: {
  readonly label: string;
  readonly options: readonly PickOption[];
}) {
  if (options.length === 0) return null;
  return (
    <nav aria-label={label} className='flex flex-wrap gap-1 rounded-control bg-line p-1'>
      {options.map((option) => (
        <Link
          key={option.key}
          href={option.href}
          aria-current={option.selected ? 'true' : undefined}
          className={SEGMENT}
        >
          {option.label}
        </Link>
      ))}
    </nav>
  );
}

function SidoPicker({ options }: { readonly options: readonly PickOption[] }) {
  if (options.length === 0) return null;
  const current = options.find((option) => option.selected);
  return (
    <details className='relative'>
      <summary className='inline-flex h-11 cursor-pointer items-center gap-1 rounded-control px-2 text-body font-bold text-ink-1'>
        {current?.label ?? '시도'}
      </summary>
      <nav
        aria-label='시도'
        className='absolute top-full left-0 z-10 mt-1 grid w-max grid-cols-3 gap-1 rounded-panel bg-card p-2 shadow-md'
      >
        {options.map((option) => (
          <Link
            key={option.key}
            href={option.href}
            aria-current={option.selected ? 'true' : undefined}
            className={SEGMENT}
          >
            {option.label}
          </Link>
        ))}
      </nav>
    </details>
  );
}

/** 화면 머리 오른쪽의 지역·기간 고르개다. 사업장 고르개는 판 머리에 따로 둔다 — 시안처럼 판이 누구의 값인지 그 자리에서 말한다. */
export function AnalysisPickerBar({ pickers }: { readonly pickers: AnalysisPickers }) {
  return (
    <div data-slot='analysis-pickers' className='flex flex-wrap items-center justify-end gap-3'>
      <SidoPicker options={pickers.sidos} />
      <PickGroup label='지역' options={pickers.areas} />
      <PickGroup label='기간' options={pickers.periods} />
    </div>
  );
}
