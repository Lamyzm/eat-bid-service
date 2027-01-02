/**
 * @module 책임: 업체 한 곳과 지난 12달 같은 공고에 함께 넣은 고객을 상대마다 한 줄로 그린다(admin-ia README §5.2, spec §1.4, #712). 줄 꼴은 고객
 * 화면 사업장 줄과 같다 — 상대 쪽 비율이 앞이다. 이 업체의 `우리 고객`은 서버가 이미 뺐다.
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import { stateActionLabel } from '@/shared/lib/state-action';
import { Button } from '@/shared/ui/button';
import type { Temporal } from '@eatbid/domain';

import type { OperatorFirmSharedCustomersV1Response } from '@/api/operator';
import { FactLine } from '@/shared/ui/fact-line';
import { Skeleton } from '@/shared/ui/skeleton';

import { CounterpartLink } from '@/app/(admin)/admin/_shared-customers/components/counterpart-link';
import { SharedAttemptsDialog } from '@/app/(admin)/admin/_shared-customers/components/shared-attempts-dialog';
import {
  counterpartFirms,
  uncountableFirmText
} from '@/app/(admin)/admin/_shared-customers/utils/counterpart-firms';
import {
  counterpartLine,
  UNCOUNTABLE_COUNTERPART_TEXT,
  windowText
} from '@/app/(admin)/admin/_shared-customers/utils/present-shared';
import { useFirmShared, type FirmSharedState } from '../hooks/use-firm-shared';

const SHARED_READ_FAILED = customerStateCopy('cell.read-failed', {
  subject: '같은 공고에 넣은 고객'
}).title;
const RETRY_LABEL = stateActionLabel('cell.read-failed', 'retry');

const LINK = 'font-semibold text-brand-strong hover:underline';

interface FirmSharedPanelProps {
  readonly supplierPartyId: string;
  /** 판 문장 안의 이 업체 이름이다. */
  readonly firmName: string;
  readonly today: Temporal.PlainDate;
}

function Lines({
  supplierPartyId,
  firm,
  firmName,
  today
}: {
  readonly supplierPartyId: string;
  readonly firm: OperatorFirmSharedCustomersV1Response['firm'];
  readonly firmName: string;
  readonly today: Temporal.PlainDate;
}) {
  if (firm.attemptCount === 0) return <p className='text-ink-3'>이 기간에 투찰한 공고가 없어요</p>;
  const counterparts = counterpartFirms(firm.counterparts);
  const uncountable = counterpartFirms(firm.uncountableCounterparts);
  const hidden = firm.counterpartCount - counterparts.length;
  const hiddenUncountable = firm.uncountableCount - uncountable.length;
  return (
    <>
      {counterparts.length === 0 ? (
        <p className='text-ink-3'>같은 공고에 넣은 고객이 없어요</p>
      ) : (
        <ul className='grid gap-2'>
          {counterparts.map((same) => {
            const [counterpart] = same;
            const line = counterpartLine(counterpart, firmName, today.year);
            return (
              <li key={counterpart.registeredBusinessId} className='grid gap-0.5'>
                <span className='flex flex-wrap items-center gap-x-2'>
                  <CounterpartLink firm={same} name={line.name} className={LINK} />
                  {same.length === 1 ? <span className='text-ink-3'>{line.standing}</span> : null}
                  <SharedAttemptsDialog
                    source={{ kind: 'firm', supplierPartyId }}
                    counterpartWorkspaceId={counterpart.customer.workspaceId}
                    businessName={firmName}
                    counterpartName={line.name}
                    byArea={line.byArea}
                    trigger={line.shared}
                    today={today}
                  />
                </span>
                <span className='flex flex-wrap gap-x-3 text-label tabular-nums'>
                  <span className='text-ink-2'>{line.theirShare}</span>
                  <span className='text-ink-2'>{line.ownShare}</span>
                  <span className='text-ink-3'>{line.last}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {hidden > 0 ? <p className='text-ink-3 tabular-nums'>그 밖에 {hidden}곳</p> : null}
      {firm.uncountableCount === 0 ? null : (
        <p className='flex flex-wrap items-center gap-x-2 text-ink-3'>
          <span>
            {UNCOUNTABLE_COUNTERPART_TEXT} {firm.uncountableCount}곳 ·
          </span>
          {uncountable.map((same) => (
            <CounterpartLink
              key={same[0].registeredBusinessId}
              firm={same}
              name={uncountableFirmText(same)}
              className={LINK}
            />
          ))}
          {hiddenUncountable > 0 ? <span>그 밖에 {hiddenUncountable}곳</span> : null}
        </p>
      )}
    </>
  );
}

export function FirmSharedPanel({ supplierPartyId, firmName, today }: FirmSharedPanelProps) {
  const read = useFirmShared(supplierPartyId);
  return (
    <section
      aria-labelledby='firm-shared-title'
      className='grid gap-2 rounded-panel bg-panel px-4 py-4 text-body'
    >
      <h2 id='firm-shared-title' className='font-bold'>
        같은 공고에 넣은 고객
      </h2>
      {read.kind === 'ready' ? (
        <FactLine
          facts={[
            windowText(read.board.window),
            `${firmName} 투찰 ${read.board.firm.attemptCount}건`
          ]}
          className='text-label text-ink-3 tabular-nums'
        />
      ) : null}
      <SharedBody read={read} supplierPartyId={supplierPartyId} firmName={firmName} today={today} />
    </section>
  );
}

function SharedBody({ read, ...lines }: FirmSharedPanelProps & { readonly read: FirmSharedState }) {
  switch (read.kind) {
    case 'reading':
      return <Skeleton className='h-5 w-2/3' />;
    case 'failed':
      return (
        <p role='alert' className='flex items-center gap-2 text-label text-ink-3'>
          {SHARED_READ_FAILED}
          <Button variant='outline' size='sm' onClick={read.retry}>
            {RETRY_LABEL}
          </Button>
        </p>
      );
    case 'ready':
      return <Lines {...lines} firm={read.board.firm} />;
  }
}
