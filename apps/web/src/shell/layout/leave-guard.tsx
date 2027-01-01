/**
 * @module 책임: 저장하지 않은 것이 있는 운영 화면을 메뉴나 명령 검색으로 떠나려 하면 이동을 멈추고 그 화면에 알린다. 묻는 창은 그 화면이 그린다(#1693).
 */
'use client';

import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useState,
  type ReactNode
} from 'react';

/** 멈추려면 true를 돌려준다. 나중에 `go`를 부르면 멈춘 이동을 이어서 한다. */
type HoldLeaving = (go: () => void) => boolean;

interface LeaveGuard {
  readonly register: (hold: HoldLeaving) => () => void;
  readonly tryHold: HoldLeaving;
}

const LeaveGuardContext = createContext<LeaveGuard | null>(null);

function createLeaveGuard(): LeaveGuard {
  let current: HoldLeaving | null = null;
  return {
    register: (hold) => {
      current = hold;
      return () => {
        if (current === hold) current = null;
      };
    },
    tryHold: (go) => current?.(go) ?? false
  };
}

export function LeaveGuardProvider({ children }: { readonly children: ReactNode }) {
  const [guard] = useState(createLeaveGuard);
  return <LeaveGuardContext value={guard}>{children}</LeaveGuardContext>;
}

function useLeaveGuard(): LeaveGuard {
  const guard = use(LeaveGuardContext);
  if (guard === null) throw new Error('LeaveGuardProvider 밖에서는 이동을 멈출 수 없습니다.');
  return guard;
}

/** 저장하지 않은 것을 가진 화면이 부른다. 화면이 숨으면 멈추지 않는다. */
export function useHoldLeaving(hold: HoldLeaving): void {
  const guard = useLeaveGuard();
  const ask = useEffectEvent(hold);
  useEffect(() => guard.register((go) => ask(go)), [guard]);
}

/** 단추나 명령으로 옮길 때 쓴다. */
export function useGuardedPush(): (href: Route) => void {
  const guard = useLeaveGuard();
  const router = useRouter();
  return useCallback(
    (href) => {
      const go = () => router.push(href);
      if (!guard.tryHold(go)) go();
    },
    [guard, router]
  );
}

/** `Link`의 `onNavigate`에 둔다. 새 창으로 여는 누름은 이 화면을 떠나지 않아 Next가 부르지 않는다. */
export function useGuardedLink(href: Route): (event: { preventDefault: () => void }) => void {
  const guard = useLeaveGuard();
  const router = useRouter();
  return (event) => {
    if (guard.tryHold(() => router.push(href))) event.preventDefault();
  };
}
