/**
 * @module 책임: 고객 한 명의 이용권 판을 상태마다 그린다 — 이력 없음·만료는 발급 폼, 이용 중은 지금 기간과 뒤에 연장한 기간·`연장`(그
 * 자리에서 펼침)·떨어진 자리의 `해지`(admin-area §6.2). 발급 전후로 전화할 사람과 번호(고객이 남긴 이름과 연락받을 번호)를 판 머리 아래에 둔다(#682·#1090).
 */
'use client';

import { Temporal } from '@eatbid/domain';
import { useState } from 'react';

import {
  extendAccountPass,
  grantAccountPass,
  type OperatorAccountPass,
  type OperatorCustomerContact,
  type OperatorCustomerV1Response
} from '@/api/operator';
import { Button } from '@/shared/ui/button';

import { ToneTag } from '@/shared/ui/tone-tag';
import { usePassCommand } from '@/app/(admin)/admin/customers/_hooks/use-pass-command';
import { kstDateOf } from '@/app/(admin)/admin/_utils/pass-dates';
import { expiryText, passStateLabel } from '@/app/(admin)/admin/customers/_utils/present-customer';
import { livePasses, passLineText, type PassFormCommand } from '../utils/present-pass';
import { PassForm } from './pass-form';
import { TerminateDialog } from './terminate-dialog';

interface PassBoardProps {
  readonly customer: OperatorCustomerV1Response;
  readonly board: OperatorAccountPass;
  readonly name: string;
  readonly contact: OperatorCustomerContact;
}

export function PassBoard({ customer, board, name, contact }: PassBoardProps) {
  // 화면의 지금은 서버가 답한 시각이다. 컴포넌트 안에서 시계를 읽지 않는다.
  const now = Temporal.Instant.from(board.asOf);
  const today = kstDateOf(now);
  const [extending, setExtending] = useState(false);
  const grant = usePassCommand((command: PassFormCommand) =>
    grantAccountPass(customer.workspaceId, command)
  );
  const extend = usePassCommand((command: PassFormCommand) =>
    extendAccountPass(customer.workspaceId, command)
  );
  const summary = customer.pass;
  const state = passStateLabel(summary.state, false);
  const live = livePasses(board, now);
  const last = summary.lastPass;
  const noBusiness = customer.businesses.length === 0;
  const running = summary.state === 'active' || summary.state === 'ending';

  return (
    <section
      aria-labelledby='pass-title'
      data-slot='pass-board'
      className='grid gap-3.5 rounded-panel bg-panel px-5 py-4.5'
    >
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div className='flex flex-wrap items-center gap-2.5'>
          <h2 id='pass-title' className='text-body font-bold'>
            이용권
          </h2>
          <ToneTag tone={state.tone}>{state.text}</ToneTag>
          {summary.endsAt === null ? null : (
            <span className='font-bold tabular-nums'>
              만료일 {expiryText(summary.endsAt, today)}
            </span>
          )}
        </div>
        {running ? (
          // 늘 누르는 연장과 되돌리기 어려운 해지 사이를 벌려 잘못 누르지 않게 한다(시안 ⑥).
          <div className='flex items-center gap-7'>
            <Button
              variant='secondary'
              size='sm'
              aria-expanded={extending}
              onClick={() => setExtending((open) => !open)}
            >
              {extending ? '연장 닫기' : '연장'}
            </Button>
            <TerminateDialog
              workspaceId={customer.workspaceId}
              name={name}
              loginEmails={customer.members.map((member) => member.email)}
              live={live}
              now={now}
              today={today}
            />
          </div>
        ) : null}
      </div>
      <dl data-slot='contact-phone' className='flex gap-2 text-body'>
        <dt className='shrink-0 text-ink-3'>연락받을 번호</dt>
        <dd className='flex min-w-0 flex-wrap gap-x-2'>
          {contact.name === null ? null : <span className='wrap-anywhere'>{contact.name}</span>}
          <span className='select-all tabular-nums'>{contact.phoneNumber ?? '없음'}</span>
        </dd>
      </dl>
      {noBusiness ? <p className='text-body text-ink-2'>사업장이 없어요</p> : null}

      {running ? (
        <>
          <ul className='grid gap-1 text-body text-ink-2 tabular-nums'>
            {live.map((pass, index) => (
              <li key={pass.accountPassId}>
                {index === 0 ? '지금 기간' : '뒤에 연장한 기간'} · {passLineText(pass, today)}
              </li>
            ))}
          </ul>
          {extending ? (
            <PassForm
              mode='extend'
              now={now}
              today={today}
              liveEndsAt={summary.endsAt}
              initial={{
                months: last?.months ?? null,
                reason: last?.reason ?? null,
                payerName: last?.payerName ?? null
              }}
              pending={extend.isPending}
              result={extend.data}
              onSubmit={(command) =>
                extend.mutate(command, {
                  onSuccess: (outcome) => {
                    if (outcome.kind === 'saved') setExtending(false);
                  }
                })
              }
            />
          ) : null}
        </>
      ) : (
        <PassForm
          mode='grant'
          now={now}
          today={today}
          liveEndsAt={null}
          initial={{ months: null, reason: null, payerName: null }}
          pending={grant.isPending}
          result={grant.data}
          onSubmit={(command) => grant.mutate(command)}
        />
      )}
    </section>
  );
}
