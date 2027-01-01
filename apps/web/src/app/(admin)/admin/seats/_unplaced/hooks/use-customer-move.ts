/**
 * @module 책임: 맨 위 띠에서 고른 고객으로 주소를 옮기고, 그 고객이 화면에 올 때까지 누구로 옮기는 중인지 알려 준다(#1600). 그사이 표는 앞에 고른 고객을 들고
 * 있어, 눌리면 앞 고객을 넣는 창이 열린다.
 */
'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import { buildSeatRoute } from '@/routing/admin';

export function useCustomerMove() {
  const router = useRouter();
  const [moving, startMove] = useTransition();
  const [target, setTarget] = useState<string | null>(null);
  const movingTo = moving ? target : null;
  const moveTo = (workspaceId: string) => {
    // 같은 이름을 두 번 누르면 뒤로 가기에 같은 화면이 두 번 쌓인다.
    if (movingTo === workspaceId) return;
    setTarget(workspaceId);
    startMove(() => router.push(buildSeatRoute({ workspaceId })));
  };
  return { movingTo, moveTo };
}
