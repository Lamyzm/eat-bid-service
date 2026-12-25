/** @module 책임: 내 계정에 할 일이 남았으면 계정 단추에 파란 점을 찍고 읽기 도구에 그 뜻을 말한다. 못 읽었으면 점이 없다. */
'use client';

import type { MyReadinessV1Response, PrivateWorkspaceScope } from '@/api/account';

import { useKnownReadiness } from '../hooks/use-known-readiness';
import { isSetupUnfinished } from '../utils/setup-unfinished';

export function SetupDot({
  id,
  scope,
  initialReadiness
}: {
  /** 단추의 `aria-describedby`가 가리키는 이름이다. */
  readonly id: string;
  readonly scope: PrivateWorkspaceScope;
  /** layout이 같은 요청에서 읽은 답이다. */
  readonly initialReadiness: MyReadinessV1Response | undefined;
}) {
  const readiness = useKnownReadiness(scope, initialReadiness);
  if (readiness === undefined || !isSetupUnfinished(readiness)) return null;
  return (
    <span className='absolute -top-0.5 -right-0.5 size-3 rounded-full border-2 border-panel bg-brand'>
      <span id={id} className='sr-only'>
        내 계정에 할 일이 남았어요
      </span>
    </span>
  );
}
