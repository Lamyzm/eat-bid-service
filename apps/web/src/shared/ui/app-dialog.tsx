/**
 * @module 책임: 화면의 모든 대화창이 쓰는 공용 틀 하나 — 확인·입력·긴 내용·크게 보기 네 꼴과, 폭 400 아래에서 같은 머리·본문·바닥을 아래 시트로
 * 바꿔 그리는 판정을 소유한다(설계 01 §1.4, #916). 높이 한도와 본문만 스크롤하는 규칙도 여기 하나에 둔다(#900).
 */
'use client';

import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { useRender } from '@base-ui/react/use-render';
import * as React from 'react';

import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import {
  DialogClose,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogTitle
} from '@/shared/ui/dialog';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle
} from '@/shared/ui/drawer';

/**
 * 대화창 네 꼴이다. 새 꼴이 필요하면 설계 01 §1.4 표를 먼저 고친다. `expand`는 화면 안 그림을 크게 보는 판으로, 화면을 꽉 채우고 폭과
 * 상관없이 가운데 판이다(아래 시트로 바꾸면 그림이 반만 보인다, #998).
 */
export type AppDialogVariant = 'confirm' | 'form' | 'long' | 'expand';

/** 닫는 까닭과 막기다. 가운데 판·시트 두 부품이 같은 꼴로 준다. */
export interface AppDialogChangeDetails {
  readonly reason: string;
  /** 닫게 한 사건이다. 안쪽이 이미 쓴 Esc(`defaultPrevented`)를 가려낼 때 본다. */
  readonly event?: Event;
  readonly cancel: () => void;
}

/** 가운데 판이냐 아래 시트냐다. 폭으로만 고르고 내용은 같다. */
type AppDialogMode = 'center' | 'sheet';

/**
 * 시트로 바꾸는 폭이다. 테마의 화면 폭 경계(sm 640 …)와 별개인 모달만의 경계라 여기 둔다 — 400 폭은 휴대폰 한 손 크기이고, 그 위에서는
 * 가장 넓은 긴 내용 판(520)도 좌우 여백을 남기고 들어간다.
 */
const SHEET_QUERY = '(max-width: 399px)';

/**
 * 열 때 한 번만 묻는다. CSS로 두 꼴을 다 그리고 숨기면 초점 덫이 둘이 되고, 열린 동안 폭을 따라 바꾸면 입력 중인 칸이 다시 그려져
 * 적던 글과 초점을 잃는다.
 */
function pickMode(): AppDialogMode {
  if (typeof window === 'undefined') return 'center';
  return window.matchMedia(SHEET_QUERY).matches ? 'sheet' : 'center';
}

interface AppDialogContextValue {
  readonly mode: AppDialogMode;
  readonly variant: AppDialogVariant;
}

const AppDialogContext = React.createContext<AppDialogContextValue | null>(null);

function useAppDialog(): AppDialogContextValue {
  const context = React.useContext(AppDialogContext);
  if (context === null) throw new Error('AppDialog 조각은 AppDialog 안에서만 쓴다.');
  return context;
}

interface AppDialogProps {
  readonly variant: AppDialogVariant;
  readonly open: boolean;
  /** 닫는 까닭(`escape-key` 등)과 막기(`cancel()`)는 두 번째 값이 준다 — 크게 보기는 확대 중 Esc를 확대 풀기에 먼저 쓴다. */
  readonly onOpenChange: (open: boolean, details?: AppDialogChangeDetails) => void;
  /**
   * 여는 단추다. primitive의 Trigger를 쓰지 않는다 — 꼴(Dialog·Drawer)을 여는 순간 고르므로 Trigger를 그 안에 두면 누르는 순간 단추가
   * 다른 부품으로 다시 그려져 초점을 잃는다. 단추 모양은 부르는 자리가 정하고, 열기·펼침 상태는 틀이 얹는다. 닫으면 초점은 이 단추로
   * 돌아온다. 메뉴 항목처럼 부르는 자리가 `open`을 직접 올리면 두지 않아도 된다 — 그때 초점은 열기 전 자리로 돌아간다.
   */
  readonly trigger?: React.ReactElement;
  /**
   * 열릴 때 초점이 갈 요소를 준다. 두지 않으면 창 안에서 처음 초점을 받는 요소다. 그 첫 단추가 되돌리기 어려운 일이거나 `닫기`라 이어 누른
   * Enter가 그것을 눌러서는 안 될 때만 쓴다.
   */
  readonly initialFocus?: () => HTMLElement | null;
  readonly children: React.ReactNode;
}

/** 가운데 판 폭(와이어 Modal: 400·420·520)이다. 간격 단위(4px)로 적는다. */
const CENTER_WIDTH: Record<AppDialogVariant, string> = {
  confirm: 'max-w-100',
  form: 'max-w-105',
  long: 'max-w-130',
  // 화면 가장자리 16px만 남기고 꽉 채운다. 높이도 채워 그림이 남은 자리를 다 쓴다. 휴대폰 폭(sm 아래)은 가장자리 없이 화면 전체다 —
  // 16px씩 남기면 그림 범례가 두 줄 안에 들지 않는다.
  expand:
    'h-[calc(100dvh-(--spacing(8)))] max-h-none w-[calc(100%-(--spacing(8)))] max-w-none max-sm:h-dvh max-sm:w-full max-sm:rounded-none'
};

export function AppDialog({
  variant,
  open,
  onOpenChange,
  trigger,
  initialFocus,
  children
}: AppDialogProps) {
  const [mode, setMode] = React.useState<AppDialogMode>('center');
  const [shownOpen, setShownOpen] = React.useState(open);
  // 닫힘→열림을 그리는 중에 알아채 꼴을 고른다. 여는 단추로 열든 부르는 자리가 open을 올리든 같은 판정을 지나고, 같은 그리기 안에서
  // 고르므로 다른 꼴이 한 번 그려졌다 바뀌지 않는다.
  if (open !== shownOpen) {
    setShownOpen(open);
    if (open) setMode(variant === 'expand' ? 'center' : pickMode());
  }
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const context = React.useMemo(() => ({ mode, variant }), [mode, variant]);
  // 확인 창은 바깥을 눌러도 닫히지 않는다. 되돌릴 수 없는 일 앞에서 잘못 누른 바깥이 결정을 대신하지 않게 한다. Esc는 닫는다.
  const confirm = variant === 'confirm';
  const role = confirm ? 'alertdialog' : 'dialog';
  const changeOpen = (next: boolean, details: AppDialogChangeDetails) =>
    onOpenChange(next, details);
  const finalFocus = trigger === undefined ? undefined : triggerRef;
  const triggerElement = useRender({
    enabled: trigger !== undefined,
    render: trigger,
    ref: triggerRef,
    props: {
      onClick: () => onOpenChange(true),
      'aria-haspopup': 'dialog',
      'aria-expanded': open
    }
  });

  return (
    <AppDialogContext.Provider value={context}>
      {triggerElement}
      {mode === 'sheet' ? (
        <Drawer
          open={open}
          onOpenChange={changeOpen}
          disablePointerDismissal={confirm}
          swipeDirection='down'
          showSwipeHandle
        >
          <DrawerContent
            role={role}
            initialFocus={initialFocus}
            finalFocus={finalFocus}
            // 시트는 화면 높이의 90%까지 오른다(와이어 Modal ③). 부품 기본값(화면 − 96px)보다 위에 둔다.
            style={{ '--drawer-content-max-height': '90dvh' } as React.CSSProperties}
          >
            {children}
          </DrawerContent>
        </Drawer>
      ) : (
        <DialogPrimitive.Root
          open={open}
          onOpenChange={changeOpen}
          disablePointerDismissal={confirm}
        >
          <DialogPortal>
            <DialogOverlay />
            <DialogPrimitive.Popup
              data-slot='app-dialog'
              data-variant={variant}
              role={role}
              initialFocus={initialFocus}
              finalFocus={finalFocus}
              className={cn(
                // 높이 한도(화면 − 위아래 24px씩)와 세로 flex — 머리·바닥은 제자리, 본문만 스크롤한다(#900).
                'fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-(--spacing(12)))] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-panel bg-popover text-popover-foreground shadow-float ring-1 ring-foreground/10 outline-none',
                'duration-[var(--motion-duration-enter)] data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95',
                CENTER_WIDTH[variant]
              )}
            >
              {children}
            </DialogPrimitive.Popup>
          </DialogPortal>
        </DialogPrimitive.Root>
      )}
    </AppDialogContext.Provider>
  );
}

/** 머리·본문·바닥의 좌우 안쪽이다. 시트는 폭이 좁아 한 단 줄인다. */
function insetOf(mode: AppDialogMode): string {
  return mode === 'sheet' ? 'px-5' : 'px-6';
}

export function AppDialogHeader({ className, ...props }: React.ComponentProps<'div'>) {
  const { mode } = useAppDialog();
  return (
    <div
      data-slot='app-dialog-header'
      className={cn(
        'flex shrink-0 flex-col gap-1.5 pb-3',
        insetOf(mode),
        mode === 'sheet' ? 'pt-3' : 'pt-6',
        className
      )}
      {...props}
    />
  );
}

export function AppDialogTitle({ className, ...props }: React.ComponentProps<typeof DialogTitle>) {
  const { mode } = useAppDialog();
  const Title = mode === 'sheet' ? DrawerTitle : DialogTitle;
  return (
    <Title
      className={cn('text-title leading-tight font-bold text-foreground', className)}
      {...props}
    />
  );
}

export function AppDialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogDescription>) {
  const { mode } = useAppDialog();
  const Description = mode === 'sheet' ? DrawerDescription : DialogDescription;
  return <Description className={cn('text-body text-ink-2', className)} {...props} />;
}

/** 본문이다. 창 높이 한도에 닿으면 여기만 스크롤한다. */
export function AppDialogBody({ className, ...props }: React.ComponentProps<'div'>) {
  const { mode, variant } = useAppDialog();
  return (
    <div
      data-slot='app-dialog-body'
      className={cn(
        'flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain py-1',
        // 긴 내용은 위아래 선으로 굴러가는 자리를 드러낸다 — 선이 없으면 바닥 단추 뒤로 잘린 글이 끝처럼 보인다.
        variant === 'long' && 'border-y border-line py-4',
        insetOf(mode),
        className
      )}
      {...props}
    />
  );
}

interface AppDialogFooterProps extends React.ComponentProps<'div'> {
  /** 단추 바로 위에 두는 한 줄(저장 실패·거절 이유)이다. 본문이 스크롤돼도 단추와 함께 보인다. */
  readonly message?: React.ReactNode;
}

/** 바닥이다. 단추는 폭을 반씩 나누고 주 단추를 오른쪽(마지막)에 둔다. 머리의 X는 두지 않는다 — 닫기 단추와 겹친다. */
export function AppDialogFooter({ className, message, children, ...props }: AppDialogFooterProps) {
  const { mode } = useAppDialog();
  return (
    <div
      data-slot='app-dialog-footer'
      className={cn('flex shrink-0 flex-col gap-3 pt-4 pb-6', insetOf(mode), className)}
      {...props}
    >
      {message}
      <div className='grid auto-cols-fr grid-flow-col gap-2 *:w-full'>{children}</div>
    </div>
  );
}

/** 닫기 단추다. 바닥의 보조 단추 자리(왼쪽)에 둔다. */
export function AppDialogClose({ children = '닫기' }: { readonly children?: React.ReactNode }) {
  const { mode } = useAppDialog();
  const Close = mode === 'sheet' ? DrawerClose : DialogClose;
  return <Close render={<Button variant='outline' />}>{children}</Close>;
}
