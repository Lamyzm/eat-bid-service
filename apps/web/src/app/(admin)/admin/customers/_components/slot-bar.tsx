/** @module 책임: 사업장 칸이 얼마나 찼는지를 쓴 칸(파랑)·빈 칸(회색)·넘은 칸(노랑) 조각 막대로 그린다. 뜻은 곁의 글이 말한다. */
import { cn } from '@/shared/lib/cn';

import { slotSegmentsOf, type SlotSegmentKind } from '../_utils/present-slots';

const SEGMENT_CLASS: Readonly<Record<SlotSegmentKind, string>> = {
  used: 'bg-brand',
  empty: 'bg-line-2',
  over: 'bg-(--eb-tile-amber-mark)'
};

/** 폭과 높이는 부르는 자리가 정한다(목록 줄 96×8, 고객 한 명 150×10, 칸 수 창 전체 폭×12). */
export function SlotBar({
  slots,
  used,
  className
}: {
  readonly slots: number;
  readonly used: number;
  readonly className?: string;
}) {
  return (
    <span
      aria-hidden
      data-slot='slot-bar'
      className={cn('flex h-2 w-24 gap-0.5 overflow-hidden rounded-full', className)}
    >
      {slotSegmentsOf(slots, used).map((segment, index) => (
        <span
          key={index}
          data-kind={segment.kind}
          className={cn('min-w-0', SEGMENT_CLASS[segment.kind])}
          style={{ flexGrow: segment.weight, flexBasis: 0 }}
        />
      ))}
    </span>
  );
}
