/**
 * @module 책임: 가리킨 요소(또는 그림 위 가상 점)를 짧게 설명하는 tooltip provider·trigger·popup primitive를 제공한다. 기본 꼴은 홈·결과·공고
 * 상세 재설계의 어두운 말풍선 하나(PDR-0035 공통, #1177)이고, 아직 다시 짓지 않은 화면은 부품판 흰 꼴(`kit`)을 쓴다.
 */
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

// 재설계 시안(`1797778559-692d`)의 툴팁은 어두운 말풍선 하나다: 글자 1 색 바탕·흰 글 13/600·반경 10·안쪽 6/10·`shadow-float`, 화살표 없음
// (시안 `.mbars [data-tip]`·`.kpi .fbk`). 어둡게에서는 바탕·글이 뒤집혀 밝은 말풍선이 된다. 줄이 여럿인 팁(사업장별 숫자)은 부르는 자리가 줄을 쌓는다.
const BUBBLE_POPUP =
  'max-w-xs rounded-cta bg-foreground px-2.5 py-1.5 text-table font-semibold text-background shadow-float';

// 부품판 팁 `.tip`: 흰 판·반경 10·안쪽 8/10·글 13 `ink-2`·`shadow-float`, 화살표 없음. 굵은 값은 부르는 자리가 `font-semibold text-ink-1`로 둔다.
// 아직 다시 짓지 않은 화면의 팁이다 — 안에 든 글이 흰 바탕을 전제로 색을 고르므로 어두운 꼴로 한꺼번에 바꾸지 않는다.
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
        // 그림 팁은 그림 틀 안에서만 뜬다(plot-tooltip). 다른 팁은 기본 칸(화면)을 쓴다.
        collisionBoundary={collisionBoundary}
        collisionPadding={collisionPadding}
        className='isolate z-50'
      >
        <TooltipPrimitive.Popup
          data-slot='tooltip-content'
          data-variant={variant}
          className={cn(
            'z-50 inline-flex w-fit origin-(--transform-origin) items-center gap-1.5 data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-[state=delayed-open]:animate-in data-[state=delayed-open]:fade-in-0 data-[state=delayed-open]:zoom-in-95 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95',
            variant === 'kit' ? KIT_POPUP : BUBBLE_POPUP,
            className
          )}
          {...props}
        >
          {children}
        </TooltipPrimitive.Popup>
      </TooltipPrimitive.Positioner>
    </TooltipPrimitive.Portal>
  );
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider };
