/**
 * @module 책임: 브라우저 기록의 한 칸 뒤로 가는 단추를 소유한다. 돌아갈 기록이 없는 탭에서는 단추 대신 부르는 쪽이 준 것을 그린다 — 상태 화면이
 * 서버 부품이어도 이 판정과 이동만 브라우저에서 돈다.
 */
'use client';

import { useRouter } from 'next/navigation';
import { useSyncExternalStore, type ReactNode } from 'react';

import { Button, type ButtonProps } from './button';

const noSubscription = () => () => {};
// 새 탭·공유 링크로 바로 들어온 화면은 기록이 한 칸뿐이라 `router.back()`이 아무 일도 하지 않는다. 죽은 단추를 두지 않는다.
const hasHistory = () => window.history.length > 1;
// 서버는 기록을 모른다. 단추를 그려 두고 붙은 뒤 기록이 없으면 거둔다 — 거꾸로 하면 대부분의 화면에서 단추가 늦게 튀어나온다.
const serverHasHistory = () => true;

export function BackButton({
  label,
  variant = 'ghost',
  className,
  fallback = null
}: {
  readonly label: ReactNode;
  readonly variant?: ButtonProps['variant'];
  readonly className?: string;
  /** 돌아갈 기록이 없을 때 그 자리에 둘 것이다. 같은 크기의 링크를 주면 옆 글이 밀리지 않는다. */
  readonly fallback?: ReactNode;
}) {
  const router = useRouter();
  const canGoBack = useSyncExternalStore(noSubscription, hasHistory, serverHasHistory);
  if (!canGoBack) return fallback;
  return (
    <Button variant={variant} className={className} onClick={() => router.back()}>
      {label}
    </Button>
  );
}
