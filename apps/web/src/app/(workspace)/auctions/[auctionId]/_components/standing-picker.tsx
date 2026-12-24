/** @module 책임: 화면의 기준이 될 사업장 한 곳을 고르는 단추와 목록을 그린다. 명단이 나온 공고는 이름 옆에 그 사업장의 등수가 붙고, 한 곳뿐인 계정은 이름만 선다. */
'use client';

import { BusinessPicker } from '@/entities/business-picker/components/business-picker';
import { presentBusinessOptions } from '@/entities/business-picker/utils/present-business-options';
import { cn } from '@/shared/lib/cn';

import { useOutcome } from '../_hooks/use-outcome';
import { useRoster } from '../_hooks/use-roster';
import { useStanding } from '../_hooks/use-standing';
import { resultTextOf } from '../_utils/standing';

export function StandingPicker() {
  const { businesses, standing, pick } = useStanding();
  const outcome = useOutcome();
  const roster = useRoster();
  if (standing === null) return null;
  const mark = (businessId: string) => {
    const text =
      outcome.kind === 'ready'
        ? resultTextOf(outcome.value, businessId, roster.kind === 'ready' ? roster.value : null)
        : null;
    return text === null ? null : (
      <span
        className={cn('shrink-0 tabular-nums', text.placed ? 'text-brand-strong' : 'text-ink-3')}
      >
        {text.text}
      </span>
    );
  };
  if (businesses.length === 1)
    return (
      <p className='flex min-w-0 gap-1.5 px-2 text-label font-bold text-ink-1'>
        <span className='truncate'>{standing.name}</span>
        {mark(standing.businessId)}
      </p>
    );
  return (
    <BusinessPicker
      options={presentBusinessOptions(
        businesses.map(({ businessId, name }) => ({ businessId, name, receivesValue: true }))
      )}
      value={standing.businessId}
      onChange={pick}
      trailing={mark}
    />
  );
}
