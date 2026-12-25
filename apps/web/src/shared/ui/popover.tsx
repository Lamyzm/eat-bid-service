/** @module 책임: 값을 고르는 것이 아니라 여러 칸을 한 패널에 담아 여는 여닫이의 trigger·패널 primitive(옛 꼴과 부품판 `kit` 꼴)를 제공한다. */
'use client';

import * as React from 'react';
import { Popover as PopoverPrimitive } from '@base-ui/react/popover';

import { cn } from '@/shared/lib/cn';
import { controlPillClass, controlPillIconClass } from './control-pill';
import { IconChevronDown } from '@tabler/icons-react';

/**
 * `Combobox`·`Select`와 나눈 기준은 **패널 안에 무엇이 있느냐**다. 고를 항목 목록이면 그 둘이고,
 * 서로 다른 입력 여럿(기간의 시작·종료, 명단의 최소·최대)이면 이것이다. 목록이 아닌 것을 목록
 * primitive에 넣으면 방향키가 항목을 옮기려 들고 Enter가 값을 고르려 든다.
 *
 * 초점 가둠·복귀·Esc는 Base UI가 소유한다. 직접 만들지 않는다.
 */
const Popover = PopoverPrimitive.Root;

/**
 * 같은 줄에 선 다른 조건 칸과 **같은 모양**이어야 한다. 조건 막대는 여닫이가 여섯 개 나란히 서는
 * 자리라 테두리·높이·화살표가 칸마다 다르면 사용자는 서로 다른 종류의 조작으로 읽는다.
 */
function PopoverTrigger({
  className,
  children,
  appearance = 'pill',
  ...props
}: PopoverPrimitive.Trigger.Props & {
  /**
   * `bare`는 껍데기를 `render`로 받은 단추(부품판 조건 칩 `<Button variant="chip"/>`, 사업장 고르기 칸)에 맡긴다. 껍데기 클래스를
   * 겹치면 칩 높이 28 위에 옛 32 테두리가 남는다. 여닫이라는 `⌄`는 두 꼴 모두 둔다. `plain`은 안에 든 것이 그대로 단추 그림인
   * 자리(말 옆 `?`)라 껍데기도 `⌄`도 붙이지 않는다.
   */
  readonly appearance?: 'pill' | 'bare' | 'plain';
}) {
  const bare = appearance !== 'pill';
  return (
    <PopoverPrimitive.Trigger
      data-slot='popover-trigger'
      className={cn(
        !bare && controlPillClass,
        !bare && 'focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50',
        className
      )}
      {...props}
    >
      {children}
      {appearance === 'plain' ? null : (
        <IconChevronDown
          aria-hidden
          className={bare ? 'pointer-events-none size-3.5 shrink-0' : controlPillIconClass}
        />
      )}
    </PopoverPrimitive.Trigger>
  );
}

// 부품판 떠 있는 판(조건 판·사업장 목록): 반경 12·`shadow-float`·안쪽 8. 최대 높이는 min(420, 화면 남은 높이)이고 그 안에서 스크롤한다 —
// 남은 높이는 Base UI가 기준 칸에서 화면 끝까지 잰 값(`--available-height`)이라 머리 높이를 숫자로 빼지 않는다.
const KIT_CONTENT =
  'max-h-[min(420px,var(--available-height))] min-w-0 overscroll-contain rounded-panel bg-panel p-2 text-table text-ink-2 shadow-float ring-0';

function PopoverContent({
  className,
  children,
  side = 'bottom',
  sideOffset = 6,
  align = 'start',
  variant = 'default',
  collisionAvoidance,
  collisionPadding,
  arrowPadding,
  ...props
}: PopoverPrimitive.Popup.Props &
  Pick<
    PopoverPrimitive.Positioner.Props,
    'align' | 'side' | 'sideOffset' | 'collisionAvoidance' | 'collisionPadding' | 'arrowPadding'
  > & {
    readonly variant?: 'default' | 'kit';
  }) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Positioner
        side={side}
        sideOffset={sideOffset}
        align={align}
        // 목록처럼 `--available-height`로 키를 줄이는 펼침은 위·아래만 오가게 `{ fallbackAxisSide: 'none' }`을 준다(Base UI의 드롭다운 기본값).
        // 주지 않으면 위·아래 모두 모자랄 때 옆으로 비켜 열려 단추와 떨어진다.
        collisionAvoidance={collisionAvoidance}
        collisionPadding={collisionPadding}
        arrowPadding={arrowPadding}
        className='isolate z-50'
      >
        <PopoverPrimitive.Popup
          data-slot='popover-content'
          className={cn(
            'max-h-(--available-height) min-w-52 origin-(--transform-origin) overflow-y-auto rounded-lg bg-popover p-2 break-keep [overflow-wrap:anywhere] text-popover-foreground shadow-md ring-1 ring-foreground/10 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0',
            variant === 'kit' && KIT_CONTENT,
            className
          )}
          {...props}
        >
          {children}
        </PopoverPrimitive.Popup>
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  );
}

const PopoverArrow = PopoverPrimitive.Arrow;
const PopoverClose = PopoverPrimitive.Close;
const PopoverTitle = PopoverPrimitive.Title;
const PopoverDescription = PopoverPrimitive.Description;

export {
  Popover,
  PopoverArrow,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger
};
