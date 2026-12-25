/** @module 책임: 줄 고르기·모두 고르기에 쓰는 공통 Checkbox(20px·모서리 칩)의 시각과 접근성 기본값을 제공한다. */
'use client';

import { Checkbox as CheckboxPrimitive } from '@base-ui/react/checkbox';
import { IconCheck, IconMinus } from '@tabler/icons-react';

import { cn } from '@/shared/lib/cn';

/**
 * 누르는 자리는 표 줄 안에서도 40px이 되도록 바깥 여백으로 넓히지 않고, 줄 칸 전체를 label로 감싸는 쪽에 맡긴다. 상태는 체크 표시
 * 모양으로도 말해 색에만 기대지 않는다.
 */
function Checkbox({ className, ...props }: CheckboxPrimitive.Root.Props) {
  return (
    <CheckboxPrimitive.Root
      data-slot='checkbox'
      className={cn(
        'peer inline-flex size-5 not-data-disabled:cursor-pointer shrink-0 items-center justify-center rounded-chip border-2 border-ink-3 bg-card text-on-brand transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 data-disabled:cursor-not-allowed data-disabled:opacity-50 data-checked:border-brand data-checked:bg-brand data-indeterminate:border-brand data-indeterminate:bg-brand',
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot='checkbox-indicator'
        render={(indicatorProps, state) => (
          <span {...indicatorProps}>
            {state.indeterminate ? (
              <IconMinus className='size-3.5' stroke={3} />
            ) : (
              <IconCheck className='size-3.5' stroke={3} />
            )}
          </span>
        )}
      />
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
