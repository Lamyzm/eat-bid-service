/**
 * @module 책임: 고객 화면 사업장 줄 아래에 그 사업장과 같은 공고에 함께 넣은 다른 고객을 상대마다 한 줄로 그린다(admin-ia README §5.2, #707).
 * 상대 쪽 비율을 앞에 두고, 이 사업장이 셀 수 없으면 0건이 아니라 지역을 정하는 길을 주며, 셀 수 없는 상대는 이름으로 보인다.
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import { stateActionLabel } from '@/shared/lib/state-action';
import { Button } from '@/shared/ui/button';
import { Temporal } from '@eatbid/domain';
import Link from 'next/link';

import type { OperatorSharedBusiness } from '@/api/operator';
import { buildCustomerAreaRoute, buildCustomerRoute } from '@/routing/admin';
import { Skeleton } from '@/shared/ui/skeleton';
import { TableCell, TableRow } from '@/shared/ui/table';

import {
  basisNoun,
  counterpartLine,
  NO_COUNTERPART_TEXT,
  SET_AREA_TEXT,
  UNCOUNTABLE_COUNTERPART_TEXT,
  UNCOUNTABLE_TARGET_TEXT,
  uncountableText,
  windowText
} from '@/app/(admin)/admin/_shared-customers/utils/present-shared';
import { SharedAttemptsDialog } from '@/app/(admin)/admin/_shared-customers/components/shared-attempts-dialog';
import { useSharedCustomers } from '../hooks/use-shared-customers';
import { sharedBusinessOf, type SharedBusinessState } from '../utils/shared-business';

const SHARED_READ_FAILED = customerStateCopy('cell.read-failed', {
  subject: '함께 넣은 고객'
}).title;
const RETRY_LABEL = stateActionLabel('cell.read-failed', 'retry');

const LINK = 'font-semibold text-brand-strong hover:underline';

interface SharedCustomerRowProps {
  readonly workspaceId: string;
  readonly registeredBusinessId: string;
  /** 판 문장 안의 이 사업장 이름이다. 상호를 모르면 `이 사업장`이다(바로 위 줄이 가리킨다). */
  readonly businessName: string;
  /** 공고 창 제목·단추 읽는 이름의 이 사업장 이름이다. 창이 뜨면 위 줄이 흐려지므로 상호를 모르면 사업자번호다. */
  readonly businessTitle: string;
  readonly columnCount: number;
  /** KST 오늘(`2026-12-11`)이다. 사업장 표는 서버가 그리므로 Temporal 값 대신 글로 건넌다 — client 경계는 평범한 값만 넘긴다. */
  readonly today: string;
}

function UncountableCounterparts({ business }: { readonly business: OperatorSharedBusiness }) {
  if (business.uncountableCount === 0) return null;
  const hidden = business.uncountableCount - business.uncountableCounterparts.length;
  // 셀 수 없는 상대는 그 고객 화면에서 지역을 정해야 셀 수 있다. 이름이 곧 그 화면으로 가는 길이다.
  return (
    <p className='flex flex-wrap items-center gap-x-2 text-ink-3'>
      <span>
        {UNCOUNTABLE_COUNTERPART_TEXT} {business.uncountableCount}곳 ·
      </span>
      {business.uncountableCounterparts.map((other) => (
        <Link
          key={other.registeredBusinessId}
          href={buildCustomerRoute(other.customer.workspaceId)}
          className={LINK}
        >
          {uncountableText(other)}
        </Link>
      ))}
      {hidden > 0 ? <span>그 밖에 {hidden}곳</span> : null}
    </p>
  );
}

function Lines({
  workspaceId,
  business,
  businessName,
  businessTitle,
  today
}: {
  readonly workspaceId: string;
  readonly business: OperatorSharedBusiness;
  readonly businessName: string;
  readonly businessTitle: string;
  readonly today: Temporal.PlainDate;
}) {
  if (business.basis === null) {
    return (
      <p className='flex flex-wrap items-center gap-x-2 text-ink-3'>
        {UNCOUNTABLE_TARGET_TEXT}
        <Link href={buildCustomerAreaRoute(workspaceId)} className={LINK}>
          {SET_AREA_TEXT}
        </Link>
      </p>
    );
  }
  const hidden = business.counterpartCount - business.counterparts.length;
  if (business.counterparts.length === 0) {
    return (
      <>
        <p className='text-ink-3'>{NO_COUNTERPART_TEXT}</p>
        <UncountableCounterparts business={business} />
      </>
    );
  }
  // 상대 이름·상태·함께 수를 칸으로 맞추고 두 비율·최근 날은 끝 칸 하나에서 사실 단위로 감는다. 이름이 길거나 옆 카드가 있어 판이 좁아도
  // 글이 판 밖으로 넘치지 않는다 — 다섯 칸을 모두 글 폭으로 세우면 1366 두 칸 배치에서 끝 칸이 잘린다.
  return (
    <>
      <ul className='grid grid-cols-[max-content_max-content_max-content_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5'>
        {business.counterparts.map((counterpart) => {
          const line = counterpartLine(counterpart, businessName, today.year);
          return (
            <li key={counterpart.registeredBusinessId} className='contents'>
              <Link href={buildCustomerRoute(counterpart.customer.workspaceId)} className={LINK}>
                {line.name}
              </Link>
              <span className='text-ink-3'>{line.standing}</span>
              <SharedAttemptsDialog
                source={{
                  kind: 'business',
                  workspaceId,
                  registeredBusinessId: business.registeredBusinessId
                }}
                counterpartWorkspaceId={counterpart.customer.workspaceId}
                businessName={businessTitle}
                counterpartName={line.name}
                byArea={line.byArea}
                trigger={line.shared}
                today={today}
              />
              <span className='flex min-w-0 flex-wrap gap-x-3 tabular-nums'>
                <span className='whitespace-nowrap text-ink-2'>{line.theirShare}</span>
                <span className='whitespace-nowrap text-ink-2'>{line.ownShare}</span>
                <span className='whitespace-nowrap text-ink-3'>{line.last}</span>
              </span>
            </li>
          );
        })}
      </ul>
      {hidden > 0 ? <p className='text-ink-3 tabular-nums'>그 밖에 {hidden}곳</p> : null}
      <UncountableCounterparts business={business} />
    </>
  );
}

export function SharedCustomerRow({
  workspaceId,
  registeredBusinessId,
  businessName,
  businessTitle,
  columnCount,
  today
}: SharedCustomerRowProps) {
  const shared = sharedBusinessOf(useSharedCustomers(workspaceId), registeredBusinessId);
  return (
    <TableRow className='border-line hover:bg-transparent'>
      <TableCell colSpan={columnCount} className='px-3 pt-0 pb-3 text-label whitespace-normal'>
        <div className='grid gap-1 rounded-control bg-press px-3 py-2'>
          <p className='font-semibold text-ink-2 tabular-nums'>
            함께 넣은 고객
            {shared.kind === 'ready' ? (
              <span className='font-normal text-ink-3'>
                {' · '}
                {windowText(shared.window)}
                {shared.business.basis === null
                  ? null
                  : ` · ${businessName} ${basisNoun(shared.business.basis)} ${shared.business.attemptCount}건`}
              </span>
            ) : null}
          </p>
          <SharedBusinessBody
            shared={shared}
            workspaceId={workspaceId}
            businessName={businessName}
            businessTitle={businessTitle}
            today={Temporal.PlainDate.from(today)}
          />
        </div>
      </TableCell>
    </TableRow>
  );
}

function SharedBusinessBody({
  shared,
  ...lines
}: {
  readonly shared: SharedBusinessState;
  readonly workspaceId: string;
  readonly businessName: string;
  readonly businessTitle: string;
  readonly today: Temporal.PlainDate;
}) {
  switch (shared.kind) {
    case 'reading':
      return <Skeleton className='h-5 w-2/3' />;
    case 'failed':
      return (
        <p role='alert' className='flex items-center gap-2 text-label text-ink-3'>
          {SHARED_READ_FAILED}
          <Button variant='outline' size='sm' onClick={shared.retry}>
            {RETRY_LABEL}
          </Button>
        </p>
      );
    case 'ready':
      return <Lines {...lines} business={shared.business} />;
  }
}
