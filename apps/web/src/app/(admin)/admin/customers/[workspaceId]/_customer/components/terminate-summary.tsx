/**
 * @module 책임: 해지 확인 창 머리의 고객·로그인·지금 기간·뒤에 연장한 기간 목록과, 고른 해지일에 무엇이 끊기는지 말하는 결과 상자를 그린다.
 */
import type { Temporal } from '@eatbid/domain';

import type { AccountPass } from '@/api/operator';

import { dateText } from '@/app/(admin)/admin/_utils/operator-text';
import { passLineText } from '../utils/present-pass';

export function TerminateSummary({
  workspaceId,
  name,
  loginEmails,
  live,
  today
}: {
  readonly workspaceId: string;
  readonly name: string;
  readonly loginEmails: readonly string[];
  readonly live: readonly AccountPass[];
  readonly today: Temporal.PlainDate;
}) {
  return (
    <dl className='grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-body'>
      <dt className='text-ink-3'>고객</dt>
      <dd className='font-bold'>
        {name} · 고객 {workspaceId}
      </dd>
      <dt className='text-ink-3'>로그인</dt>
      <dd>{loginEmails.join(', ') || '–'}</dd>
      <dt className='text-ink-3'>지금 기간</dt>
      <dd className='tabular-nums'>{live[0] === undefined ? '–' : passLineText(live[0], today)}</dd>
      {live.slice(1).map((pass) => (
        <div key={pass.accountPassId} className='contents'>
          <dt className='text-ink-3'>뒤에 연장한 기간</dt>
          <dd className='tabular-nums'>{passLineText(pass, today)}</dd>
        </div>
      ))}
    </dl>
  );
}

export function TerminationOutcome({
  expiry,
  hasLaterPasses,
  today
}: {
  /** 고른 해지일에 남는 만료일이다. 즉시 해지이거나 아직 고르지 않았으면 없다. */
  readonly expiry: Temporal.PlainDate | null;
  readonly hasLaterPasses: boolean;
  readonly today: Temporal.PlainDate;
}) {
  return (
    <div className='rounded-control bg-caution-weak px-3.5 py-3 text-body text-ink-1'>
      <b className='mb-1 block'>해지하면</b>
      <ul className='list-disc ps-5 break-keep text-pretty'>
        <li>
          {expiry === null ? '지금부터' : `${dateText(expiry.add({ days: 1 }), today)}부터`} 이 고객
          사업장에 값이 나가지 않아요
        </li>
        {hasLaterPasses ? <li>해지일 뒤의 연장한 기간도 함께 없어져요</li> : null}
      </ul>
    </div>
  );
}
