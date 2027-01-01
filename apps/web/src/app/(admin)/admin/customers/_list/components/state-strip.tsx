/**
 * @module 책임: 고객 목록 머리의 하늘색 띠에 상태마다 고객 수를 그리고, 칸을 누르면 그 상태만 거르게 한다(admin-area §7 머리).
 * 칸 수는 늘 여덟이다. 0인 칸을 빼면 고객 하나를 연장할 때마다 나머지 칸이 옆으로 밀린다.
 */
'use client';

import type { OperatorCustomerListV1Response } from '@/api/operator';
import type { CustomerStateFilter } from '@/app/(admin)/admin/customers/_utils/customer-search';
import { cn } from '@/shared/lib/cn';
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group';

type Counts = OperatorCustomerListV1Response['counts'];

const CELLS: readonly {
  readonly state: CustomerStateFilter;
  readonly count: keyof Counts;
  readonly text: string;
  /** 한 곳이라도 있으면 손볼 것이라 숫자를 갈색으로 둔다. */
  readonly watch: boolean;
}[] = [
  { state: 'all', count: 'all', text: '전체', watch: false },
  { state: 'new', count: 'new', text: '새 고객', watch: false },
  { state: 'active', count: 'active', text: '이용 중', watch: false },
  { state: 'ending', count: 'ending', text: '만료 7일 전', watch: true },
  { state: 'expired', count: 'expired', text: '만료', watch: true },
  { state: 'over', count: 'over', text: '칸 초과', watch: true },
  { state: 'no-area', count: 'noArea', text: '지역 없음', watch: true },
  { state: 'unobserved', count: 'unobserved', text: '투찰 기록 못 찾음', watch: true }
];

/**
 * 띠가 처음 붙을 때 고른 칸을 가운데로 넘긴다. 좁은 폭에서 `지역 없음`처럼 뒤쪽 상태의 주소로 들어오면 고른 칸이 띠 밖에 있어 무엇으로 걸렀는지
 * 보이지 않는다. 누른 칸은 이미 보이므로 다시 맞추지 않는다.
 */
function centerPicked(strip: HTMLDivElement | null) {
  const picked = strip?.querySelector('[aria-pressed=true]');
  if (!strip || !picked) return;
  const cell = picked.getBoundingClientRect();
  const box = strip.getBoundingClientRect();
  strip.scrollLeft += cell.left - box.left - (box.width - cell.width) / 2;
}

export function StateStrip({
  counts,
  state,
  onState
}: {
  readonly counts: Counts;
  readonly state: CustomerStateFilter;
  readonly onState: (state: CustomerStateFilter) => void;
}) {
  return (
    // 좁은 폭에서는 띠 안에서만 옆으로 넘긴다. 칸을 줄바꿈하면 고른 칸의 자리가 폭마다 달라진다.
    <div ref={centerPicked} className='overflow-x-auto rounded-summary bg-brand-weak'>
      <ToggleGroup
        aria-label='고객 상태'
        value={[state]}
        // 켜진 칸을 다시 누르면 빈 배열이 온다. 거르기는 늘 하나라 무시한다.
        onValueChange={([next]) => {
          const cell = CELLS.find((candidate) => candidate.state === next);
          if (cell !== undefined) onState(cell.state);
        }}
        // 칸마다 가장 긴 글과 고른 칸의 굵은 글이 들어가는 폭을 바닥으로 둔다. 글에 맞춰 늘리면 칸을 고를 때마다 옆 칸이 밀린다.
        className='grid w-full min-w-4xl grid-cols-[repeat(7,minmax(--spacing(26),1fr))_minmax(--spacing(34),1fr)] gap-0 rounded-none'
      >
        {CELLS.map((cell) => {
          const count = counts[cell.count] ?? 0;
          return (
            <ToggleGroupItem
              key={cell.state}
              value={cell.state}
              className='pressable grid h-auto content-center justify-normal justify-items-start gap-0 rounded-none border-brand-weak-2 px-4 py-3 text-left not-first:border-l first:rounded-l-summary last:rounded-r-summary hover:bg-brand-weak-2 hover:text-ink-1 focus-visible:ring-inset aria-pressed:border-transparent aria-pressed:bg-brand aria-pressed:text-on-brand'
            >
              <span className='text-label whitespace-nowrap text-(--eb-tile-sky-sub) in-aria-pressed:font-semibold in-aria-pressed:text-on-brand'>
                {cell.text}
              </span>
              <span
                className={cn(
                  'text-title leading-tight font-extrabold tracking-tight tabular-nums in-aria-pressed:text-on-brand',
                  cell.watch && count > 0 && 'text-caution'
                )}
              >
                {count}
              </span>
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>
    </div>
  );
}
