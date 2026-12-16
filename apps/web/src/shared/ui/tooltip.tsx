/** @module 책임: 가리킨 요소(또는 그림 위 가상 점)를 짧게 설명하는 tooltip provider·trigger·popup primitive(옛 검정 꼴과 부품판 `kit` 꼴)를 제공한다. */
'use client';

import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip';

import { cn } from '@/shared/lib/cn';

function TooltipProvider({ delay = 0, ...props }: TooltipPrimitive.Provider.Props) {
  return <TooltipPrimitive.Provider data-slot='tooltip-provider' delay={delay} {...props} />;
}

function Tooltip({ ...props }: TooltipPrimitive.Root.Props) {
  return <TooltipPrimitive.Root data-slot='tooltip' {...props} />;
}

function TooltipTrigger({ ...props }: TooltipPrimitive.Trigger.Props) {
  return <TooltipPrimitive.Trigger data-slot='tooltip-trigger' {...props} />;
}

// 부품판 팁 `.tip`: 흰 판·반경 10·안쪽 8/10·글 13 `ink-2`·`shadow-float`, 화살표 없음. 굵은 값은 부르는 자리가 `font-semibold text-ink-1`로 둔다.
const KIT_POPUP = 'max-w-xs rounded-cta bg-panel px-2.5 py-2 text-table text-ink-2 shadow-float';

function TooltipContent({
  className,
  side = 'top',
  sideOffset = 4,
  align = 'center',
  alignOffset = 0,
  variant = 'default',
  anchor,
  collisionBoundary,
  collisionPadding,
  children,
  ...props
}: TooltipPrimitive.Popup.Props &
  Pick<
    TooltipPrimitive.Positioner.Props,
    | 'align'
    | 'alignOffset'
    | 'side'
    | 'sideOffset'
    | 'anchor'
    | 'collisionBoundary'
    | 'collisionPadding'
  > & {
    readonly variant?: 'default' | 'kit';
  }) {
  const kit = variant === 'kit';
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Positioner
        // `anchor`는 그림 위 점처럼 DOM 요소가 없는 자리(Base UI `VirtualElement`)에 팁을 붙일 때 준다. 주지 않으면 trigger에 붙는다.
        // 그림은 점마다 trigger를 두지 않고 가장 가까운 점 하나에 열린 팁 하나를 옮긴다(09 §9.2 hover 팁).
        anchor={anchor}
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        // 그림 팁은 범례가 비운 위쪽을 빼고 그림 틀 안에서만 뜬다(plot-tooltip). 다른 팁은 기본 칸(화면)을 쓴다.
        collisionBoundary={collisionBoundary}
        collisionPadding={collisionPadding}
        className='isolate z-50'
      >
        <TooltipPrimitive.Popup
          data-slot='tooltip-content'
          className={cn(
            'z-50 inline-flex w-fit max-w-xs origin-(--transform-origin) items-center gap-1.5 rounded-md bg-foreground px-3 py-1.5 text-xs text-background has-data-[slot=kbd]:pr-1.5 data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 **:data-[slot=kbd]:relative **:data-[slot=kbd]:isolate **:data-[slot=kbd]:z-50 **:data-[slot=kbd]:rounded-sm data-[state=delayed-open]:animate-in data-[state=delayed-open]:fade-in-0 data-[state=delayed-open]:zoom-in-95 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95',
            kit && KIT_POPUP,
            className
          )}
          {...props}
        >
          {children}
          {kit ? null : (
            <TooltipPrimitive.Arrow className='z-50 size-2.5 translate-y-[calc(-50%-2px)] rotate-45 rounded-[2px] bg-foreground fill-foreground data-[side=bottom]:top-1 data-[side=inline-end]:top-1/2! data-[side=inline-end]:-left-1 data-[side=inline-end]:-translate-y-1/2 data-[side=inline-start]:top-1/2! data-[side=inline-start]:-right-1 data-[side=inline-start]:-translate-y-1/2 data-[side=left]:top-1/2! data-[side=left]:-right-1 data-[side=left]:-translate-y-1/2 data-[side=right]:top-1/2! data-[side=right]:-left-1 data-[side=right]:-translate-y-1/2 data-[side=top]:-bottom-2.5' />
          )}
        </TooltipPrimitive.Popup>
      </TooltipPrimitive.Positioner>
    </TooltipPrimitive.Portal>
  );
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider };
