/**
 * @module 책임: 잠깐 떴다 사라지는 알림을 공식 Toast(Base UI)의 틀·제목·설명·행동 자리와 셸 안 뜨는 자리로 제공한다. 토스트를 띄우는
 * 입구는 `notify.ts` 하나다(#240·#881).
 *
 * 우리 접근성 규칙의 예외 하나: 높은 우선순위(실패) 토스트는 Base UI가 초점 받을 수 있는 본체에 `aria-hidden`을 걸고, 같은 글을 숨은
 * `role="alert"`로 따로 읽힌다(두 번 읽히지 않게). 키보드로 들어오면 풀리고 마우스로 누를 때만 남는다 — 라이브러리 설계라 덮지 않는다.
 */
'use client';

import * as React from 'react';
import { Toast as ToastPrimitive } from '@base-ui/react/toast';
import { cn } from '@/shared/lib/cn';

import { Button } from '@/shared/ui/button';
import { toastManager } from '@/shared/ui/toast-manager';
import {
  IconX,
  IconCircleCheck,
  IconInfoCircle,
  IconAlertTriangle,
  IconAlertCircleFilled,
  IconLoader
} from '@tabler/icons-react';

function ToastProvider({ ...props }: ToastPrimitive.Provider.Props) {
  return <ToastPrimitive.Provider {...props} />;
}

function ToastPortal({ ...props }: ToastPrimitive.Portal.Props) {
  return <ToastPrimitive.Portal data-slot='toast-portal' {...props} />;
}

/**
 * 아래 가운데에 띄운다(#569, #570 합의). 위 가운데는 늘 붙어 있는 위 머리(메뉴·계정 자리)를 덮고, 오른쪽 위·아래는 xl 보조 패널과,
 * 왼쪽은 운영 왼쪽 메뉴와 겹친다. 대화창(z-50) 안에서 실패를 알려도 가리지 않게 그 위에 둔다. 폭은 sonner 시절과 같은 356px다.
 * 알림 영역 이름은 낭독기가 읽으므로 우리말로 둔다(Base UI 기본값은 영문).
 */
function ToastViewport({ className, ...props }: ToastPrimitive.Viewport.Props) {
  return (
    <ToastPrimitive.Viewport
      data-slot='toast-viewport'
      aria-label='알림'
      className={cn(
        'pointer-events-none fixed bottom-8 left-1/2 z-60 w-89 max-w-full -translate-x-1/2 outline-none',
        className
      )}
      {...props}
    />
  );
}

function Toast({ className, ...props }: ToastPrimitive.Root.Props) {
  return (
    <ToastPrimitive.Root
      data-slot='toast'
      className={cn(
        'group/toast pointer-events-auto absolute right-0 bottom-0 z-[calc(1000-var(--toast-index))] w-full origin-bottom rounded-panel border border-transparent bg-popover text-popover-foreground shadow-lg will-change-transform outline-none select-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50',
        '[--gap:0.75rem] [--height:var(--toast-frontmost-height,var(--toast-height))] [--offset-y:calc(var(--toast-offset-y)*-1+calc(var(--toast-index)*var(--gap)*-1)+var(--toast-swipe-movement-y))] [--peek:0.75rem] [--scale:calc(max(0,1-(var(--toast-index)*0.1)))] [--shrink:calc(1-var(--scale))]',
        'h-(--height) [transform:translateX(var(--toast-swipe-movement-x))_translateY(calc(var(--toast-swipe-movement-y)-(var(--toast-index)*var(--peek))-(var(--shrink)*var(--height))))_scale(var(--scale))] [transition:transform_var(--motion-duration-panel)_var(--motion-easing-standard),opacity_var(--motion-duration-panel),height_var(--motion-duration-enter)]',
        "after:absolute after:top-full after:left-0 after:h-[calc(var(--gap)+1px)] after:w-full after:content-['']",
        'data-expanded:h-(--toast-height) data-expanded:[transform:translateX(var(--toast-swipe-movement-x))_translateY(var(--offset-y))]',
        'data-limited:opacity-0 data-starting-style:[transform:translateY(150%)]',
        '[&[data-ending-style]:not([data-limited]):not([data-swipe-direction])]:[transform:translateY(150%)]',
        'data-ending-style:data-[swipe-direction=down]:[transform:translateY(calc(var(--toast-swipe-movement-y)+150%))]',
        'data-ending-style:data-[swipe-direction=left]:[transform:translateX(calc(var(--toast-swipe-movement-x)-150%))_translateY(var(--offset-y))]',
        'data-ending-style:data-[swipe-direction=right]:[transform:translateX(calc(var(--toast-swipe-movement-x)+150%))_translateY(var(--offset-y))]',
        'data-ending-style:data-[swipe-direction=up]:[transform:translateY(calc(var(--toast-swipe-movement-y)-150%))]',
        'data-expanded:data-ending-style:data-[swipe-direction=down]:[transform:translateY(calc(var(--toast-swipe-movement-y)+150%))]',
        'data-expanded:data-ending-style:data-[swipe-direction=left]:[transform:translateX(calc(var(--toast-swipe-movement-x)-150%))_translateY(var(--offset-y))]',
        'data-expanded:data-ending-style:data-[swipe-direction=right]:[transform:translateX(calc(var(--toast-swipe-movement-x)+150%))_translateY(var(--offset-y))]',
        'data-expanded:data-ending-style:data-[swipe-direction=up]:[transform:translateY(calc(var(--toast-swipe-movement-y)-150%))]',
        className
      )}
      {...props}
    />
  );
}

function ToastContent({ className, ...props }: ToastPrimitive.Content.Props) {
  return (
    <ToastPrimitive.Content
      data-slot='toast-content'
      className={cn(
        'flex h-full items-center gap-1.5 overflow-hidden p-4 transition-opacity duration-[var(--motion-duration-enter)] ease-[var(--motion-easing-standard)] data-behind:opacity-0 data-expanded:opacity-100',
        className
      )}
      {...props}
    />
  );
}

function ToastTitle({ className, ...props }: ToastPrimitive.Title.Props) {
  return (
    <ToastPrimitive.Title
      data-slot='toast-title'
      className={cn('text-body font-medium', className)}
      {...props}
    />
  );
}

function ToastDescription({ className, ...props }: ToastPrimitive.Description.Props) {
  return (
    <ToastPrimitive.Description
      data-slot='toast-description'
      className={cn('text-body', className)}
      {...props}
    />
  );
}

function ToastAction({
  className,
  render = <Button variant='outline' size='sm' />,
  ...props
}: ToastPrimitive.Action.Props) {
  return (
    <ToastPrimitive.Action
      data-slot='toast-action'
      render={render}
      className={cn('shrink-0', className)}
      {...props}
    />
  );
}

function ToastClose({
  className,
  children,
  render = <Button variant='ghost' size='icon-sm' />,
  ...props
}: ToastPrimitive.Close.Props) {
  return (
    <ToastPrimitive.Close
      data-slot='toast-close'
      aria-label='알림 닫기'
      render={render}
      className={cn(
        "relative shrink-0 text-muted-foreground after:absolute after:-inset-2 after:content-[''] hover:text-foreground",
        className
      )}
      {...props}
    >
      {children ?? <IconX aria-hidden='true' />}
    </ToastPrimitive.Close>
  );
}

function ToastIcon({ type }: { type: string | undefined }) {
  let icon: React.ReactNode = null;

  if (type === 'success') {
    icon = <IconCircleCheck aria-hidden='true' />;
  }

  if (type === 'info') {
    icon = <IconInfoCircle aria-hidden='true' />;
  }

  if (type === 'warning') {
    icon = <IconAlertTriangle aria-hidden='true' />;
  }

  if (type === 'error') {
    icon = <IconAlertCircleFilled aria-hidden='true' />;
  }

  if (type === 'loading') {
    icon = <IconLoader className='animate-spin' aria-hidden='true' />;
  }

  if (!icon) {
    return null;
  }

  return (
    <span
      data-slot='toast-icon'
      className="shrink-0 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-5"
    >
      {icon}
    </span>
  );
}

/**
 * 닫기 단추는 두지 않는다. 실패 토스트는 잠깐 뒤 스스로 닫히고, 닫기 단추와 "뒤에 성공하면 실패 토스트 걷기"를 함께 넣는 일은 #608에서
 * 되돌린 뒤 따로 남겨 둔 일이다. 행동 자리는 행동을 넘긴 토스트에만 그려진다.
 */
function ToastList() {
  const { toasts } = ToastPrimitive.useToastManager();

  return toasts.map((toastItem) => (
    <Toast key={toastItem.id} toast={toastItem}>
      <ToastContent>
        <ToastIcon type={toastItem.type} />
        <div className='flex min-w-0 flex-1 flex-col gap-0.5'>
          <ToastTitle />
          <ToastDescription />
        </div>
        <ToastAction />
      </ToastContent>
    </Toast>
  ));
}

function Toaster({ children, ...props }: ToastPrimitive.Provider.Props) {
  return (
    <ToastProvider toastManager={toastManager} {...props}>
      {children}
      <ToastPortal>
        <ToastViewport>
          <ToastList />
        </ToastViewport>
      </ToastPortal>
    </ToastProvider>
  );
}

const createToastManager = ToastPrimitive.createToastManager;
const useToastManager = ToastPrimitive.useToastManager;

export {
  Toaster,
  Toast,
  ToastAction,
  ToastClose,
  ToastContent,
  ToastDescription,
  ToastPortal,
  ToastProvider,
  ToastTitle,
  ToastViewport,
  createToastManager,
  useToastManager
};
