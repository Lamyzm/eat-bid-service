/** @module 책임: 주소의 통화가 이미 끝났거나 다른 담당자의 것일 때, 까닭과 전화할 곳으로 가는 길을 통화 화면의 틀에 그린다(#1693). */
import Link from 'next/link';

import { CALL_RESULT_TEXT } from '@/app/(admin)/admin/firms/_call-firm/utils/contact-text';
import type { CallFirm } from '@/app/(admin)/admin/firms/_call-firm/utils/present-call-firm';
import { buildCallListRoute } from '@/routing/admin';
import { buttonVariants } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';

import type { CallAccess } from '../_utils/call-access';
import { CallFrame } from './call-frame';

interface CallClosedProps {
  readonly titleId: string;
  readonly firm: CallFirm;
  readonly access: Exclude<CallAccess, { kind: 'open' }>;
}

export function CallClosed({ titleId, firm, access }: CallClosedProps) {
  return (
    <CallFrame
      titleId={titleId}
      bar={
        <h1 id={titleId} className='truncate text-stat-name font-extrabold tracking-tight'>
          {firm.name}
        </h1>
      }
    >
      <EmptyState
        title={
          access.kind === 'recorded' ? '이미 결과를 저장한 통화예요' : '다른 담당자의 통화예요'
        }
        description={
          access.kind === 'recorded'
            ? `저장된 결과: ${CALL_RESULT_TEXT[access.result]}`
            : `통화한 담당자: ${access.name}`
        }
        action={
          <Link href={buildCallListRoute(firm.id)} className={buttonVariants()}>
            전화할 곳으로
          </Link>
        }
      />
    </CallFrame>
  );
}
