/** @module 책임: 확장을 한 번도 연결하지 않은 계정의 위 머리에 `확장 설치` 단추를 세운다. 모르면 세우지 않는다. */
'use client';

import Link from 'next/link';

import type { CurrentSessionV1Response, MyReadinessV1Response } from '@/api/account';
import { isNoBusinessConnected } from '@/entities/extension-support/utils/extension-connected';
import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';

import { useKnownReadiness } from '../hooks/use-known-readiness';
import { useAccountSession } from '../use-account-session';
import { isSameAccount } from '../utils/same-account';

interface ExtensionEntryProps {
  readonly initialSession: CurrentSessionV1Response;
  readonly initialReadiness: MyReadinessV1Response | undefined;
}

function ActiveExtensionEntry({
  principalId,
  workspaceId,
  initialReadiness
}: {
  readonly principalId: string;
  readonly workspaceId: string;
  readonly initialReadiness: MyReadinessV1Response | undefined;
}) {
  const readiness = useKnownReadiness({ principalId, workspaceId }, initialReadiness);
  if (readiness === undefined || !isNoBusinessConnected(readiness.businesses)) return null;
  return (
    <Link
      href='/help/install'
      className={cn(buttonVariants({ variant: 'neutral', size: 'sm' }), 'max-sm:hidden')}
    >
      확장 설치
    </Link>
  );
}

export function ExtensionEntry({ initialSession, initialReadiness }: ExtensionEntryProps) {
  const view = useAccountSession(initialSession);
  if (view.error != null || view.session?.state !== 'active') return null;
  return (
    <ActiveExtensionEntry
      principalId={view.session.principalId}
      workspaceId={view.session.workspace.workspaceId}
      initialReadiness={isSameAccount(initialSession, view.session) ? initialReadiness : undefined}
    />
  );
}
