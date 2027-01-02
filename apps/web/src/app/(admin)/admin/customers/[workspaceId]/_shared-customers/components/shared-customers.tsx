/**
 * @module 책임: 사업장 하나와 같은 공고에 함께 넣은 다른 고객을 많이 겹친 차례로 한 줄씩 그린다(admin-ia README §5.2, #707). 건수를 누르면 상대
 * 쪽 비율과 그 공고 목록이 열린다. 이 사업장이 셀 수 없으면 0건이 아니라 지역을 정하라고 말하고, 셀 수 없는 상대는 이름으로 보인다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import { customerStateCopy } from '@eatbid/state-words';
import { useState } from 'react';

import type { OperatorSharedBusiness } from '@/api/operator';
import { CounterpartLink } from '@/app/(admin)/admin/_shared-customers/components/counterpart-link';
import { SharedAttemptsDialog } from '@/app/(admin)/admin/_shared-customers/components/shared-attempts-dialog';
import {
  counterpartFirms,
  uncountableFirmText
} from '@/app/(admin)/admin/_shared-customers/utils/counterpart-firms';
import {
  basisNoun,
  NO_COUNTERPART_TEXT,
  UNCOUNTABLE_COUNTERPART_TEXT,
  UNCOUNTABLE_TARGET_TEXT,
  windowText
} from '@/app/(admin)/admin/_shared-customers/utils/present-shared';
import { formatCount } from '@/shared/lib/number-format';
import { stateActionLabel } from '@/shared/lib/state-action';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';

import { Fold } from '@/app/(admin)/admin/customers/[workspaceId]/_components/fold';
import { useSharedCustomers } from '../hooks/use-shared-customers';
import { counterpartRowOf } from '../utils/counterpart-row';
import { sharedBusinessOf } from '../utils/shared-business';

const SHARED_READ_FAILED = customerStateCopy('cell.read-failed', {
  subject: '함께 넣은 고객'
}).title;
const RETRY_LABEL = stateActionLabel('cell.read-failed', 'retry');
const FIRST_ROWS = 4;
const ROW =
  'grid min-h-8 grid-cols-[minmax(0,1fr)_3.5rem_3.25rem_3rem] items-center gap-2.5 @min-[60rem]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)_3.25rem_3rem]';
const LINK = 'font-semibold text-ink-1 hover:underline';

interface SharedCustomersProps {
  readonly workspaceId: string;
  readonly registeredBusinessId: string;
  /** 공고 창 제목의 이 사업장 이름이다. 상호를 모르면 사업자번호다. */
  readonly businessName: string;
  readonly today: Temporal.PlainDate;
}

export function SharedCustomers(props: SharedCustomersProps) {
  const shared = sharedBusinessOf(
    useSharedCustomers(props.workspaceId),
    props.registeredBusinessId
  );
  const counted = shared.kind === 'ready' ? shared.business : null;
  return (
    <section aria-label='함께 넣은 고객' className='grid gap-2'>
      <div className='grid'>
        <h4 className='text-label font-semibold text-ink-2'>함께 넣은 고객</h4>
        <span className='min-h-5 text-table text-ink-3 tabular-nums'>
          {shared.kind === 'ready' ? windowText(shared.window) : null}
          {counted === null || counted.basis === null
            ? null
            : ` · ${basisNoun(counted.basis)} ${formatCount(counted.attemptCount)}`}
        </span>
      </div>
      {/* 늦게 오는 줄이 아래 단추를 밀지 않고, 다른 사업장을 골라도 단추가 제자리에 있게 네 줄과 그 아래 두 줄의 자리를 늘 둔다. */}
      <div className='grid min-h-51 content-start gap-1'>
        <SharedBody {...props} shared={shared} />
      </div>
    </section>
  );
}

function SharedBody({
  shared,
  ...rest
}: SharedCustomersProps & { readonly shared: ReturnType<typeof sharedBusinessOf> }) {
  switch (shared.kind) {
    case 'reading':
      return (
        <div className='grid'>
          {Array.from({ length: FIRST_ROWS }, (_, index) => (
            <div key={index} className='grid h-8 items-center'>
              <Skeleton className='h-5' />
            </div>
          ))}
        </div>
      );
    case 'failed':
      return (
        <p role='alert' className='flex items-center justify-between gap-2 text-label text-ink-3'>
          {SHARED_READ_FAILED}
          <Button variant='outline' size='sm' onClick={shared.retry}>
            {RETRY_LABEL}
          </Button>
        </p>
      );
    case 'ready':
      if (shared.business.basis === null) {
        return <p className='text-label text-ink-3'>{UNCOUNTABLE_TARGET_TEXT}</p>;
      }
      return (
        <>
          {shared.business.counterparts.length === 0 ? (
            <p className='text-label text-ink-3'>{NO_COUNTERPART_TEXT}</p>
          ) : (
            <Counterparts {...rest} business={shared.business} />
          )}
          <UncountableCounterparts business={shared.business} />
        </>
      );
  }
}

function Counterparts({
  workspaceId,
  registeredBusinessId,
  businessName,
  today,
  business
}: SharedCustomersProps & { readonly business: OperatorSharedBusiness }) {
  const [all, setAll] = useState(false);
  const counterparts = counterpartFirms(business.counterparts);
  const shown = all ? counterparts : counterparts.slice(0, FIRST_ROWS);
  const folded = counterparts.length - shown.length;
  // 서버가 줄 수를 자른 나머지다. 펼쳐도 이름을 볼 수 없으므로 수만 말한다.
  const beyond = business.counterpartCount - counterparts.length;
  return (
    <>
      <ul className='grid'>
        {shown.map((same) => {
          const [counterpart] = same;
          const row = counterpartRowOf(counterpart, same.length);
          return (
            <li key={counterpart.registeredBusinessId} className={ROW}>
              {/* 한 줄로 두어 늦게 와도 아래 단추가 밀리지 않는다. 온 이름은 올리거나 낭독기로 읽는다. */}
              <CounterpartLink
                firm={same}
                name={row.name}
                shown={row.shortName}
                className={`truncate ${LINK}`}
              />
              <span aria-hidden className='h-2.5 overflow-hidden rounded-full bg-line-2'>
                <span
                  className='block h-full bg-brand/60'
                  style={{ width: `${row.ownRatio * 100}%` }}
                />
              </span>
              <b className='text-right whitespace-nowrap tabular-nums'>{row.ownPercent}</b>
              <SharedAttemptsDialog
                source={{ kind: 'business', workspaceId, registeredBusinessId }}
                counterpartWorkspaceId={row.workspaceId}
                businessName={businessName}
                counterpartName={row.name}
                byArea={row.byArea}
                trigger={row.count}
                theirs={row.theirs}
                today={today}
                className='h-8 justify-self-end'
              />
            </li>
          );
        })}
      </ul>
      {counterparts.length > FIRST_ROWS ? (
        <Button
          variant='link'
          size='sm'
          className='justify-self-start px-0'
          aria-expanded={all}
          onClick={() => setAll((shownAll) => !shownAll)}
        >
          {all ? '접기' : `외 ${folded + beyond}곳`}
        </Button>
      ) : null}
      {folded === 0 && beyond > 0 ? (
        <p className='text-label text-ink-3 tabular-nums'>그 밖에 {beyond}곳</p>
      ) : null}
    </>
  );
}

/** 셀 수 없는 상대는 그 고객 화면에서 지역을 정해야 셀 수 있다. 이름이 곧 그 화면으로 가는 길이다. */
function UncountableCounterparts({ business }: { readonly business: OperatorSharedBusiness }) {
  if (business.uncountableCount === 0) return null;
  const uncountable = counterpartFirms(business.uncountableCounterparts);
  const hidden = business.uncountableCount - uncountable.length;
  return (
    <Fold label={`${UNCOUNTABLE_COUNTERPART_TEXT} ${business.uncountableCount}곳`}>
      <ul className='flex flex-wrap gap-x-2 gap-y-1'>
        {uncountable.map((same) => (
          <li key={same[0].registeredBusinessId}>
            <CounterpartLink firm={same} name={uncountableFirmText(same)} className={LINK} />
          </li>
        ))}
        {hidden > 0 ? <li className='text-ink-3'>그 밖에 {hidden}곳</li> : null}
      </ul>
    </Fold>
  );
}
