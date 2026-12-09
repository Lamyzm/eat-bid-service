/**
 * @module 책임: 목록 위 `오늘 연장 N곳` 띠를 그리고, 건마다 연장한 기간을 그 기간이 시작되기 전까지 취소한다(admin-area §7·§7.1).
 */
'use client';

import type { Temporal } from '@eatbid/domain';

import { cancelAccountPass } from '@/api/operator';
import { Icons } from '@/shared/ui/icons';
import { LoadingButton } from '@/shared/ui/loading-button';

import { usePassCommand } from '@/app/(admin)/admin/customers/_hooks/use-pass-command';
import { expiryText, rejectionText } from '@/app/(admin)/admin/customers/_utils/present-customer';
import type { TodayExtension } from '../utils/extension-plan';

export interface TodayBandItem extends TodayExtension {
  readonly name: string;
}

function TodayBandRow({
  item,
  today
}: {
  readonly item: TodayBandItem;
  readonly today: Temporal.PlainDate;
}) {
  const command = usePassCommand(() =>
    cancelAccountPass(item.workspaceId, { accountPassId: item.accountPassId })
  );
  const rejected =
    command.data?.kind === 'rejected' ? rejectionText(command.data.rejection, today) : null;
  return (
    <li className='flex min-h-12 items-center gap-3 py-1 ps-9 pe-3.5 text-body'>
      <span className='min-w-0 truncate'>
        <b>{item.name}</b>
        {item.nextEndsAt === null ? null : (
          <span className='tabular-nums'> 만료일 {expiryText(item.nextEndsAt, today)}</span>
        )}
      </span>
      {rejected === null ? null : (
        <span role='status' className='text-label text-danger'>
          {rejected}
        </span>
      )}
      <LoadingButton
        variant='ghost'
        size='sm'
        className='ms-auto text-brand-strong'
        loading={command.isPending}
        onClick={() => command.mutate(undefined)}
        aria-label={`${item.name} 연장 취소`}
      >
        취소
      </LoadingButton>
    </li>
  );
}

export function TodayBand({
  items,
  today
}: {
  readonly items: readonly TodayBandItem[];
  readonly today: Temporal.PlainDate;
}) {
  if (items.length === 0) return null;
  return (
    <section
      aria-labelledby='today-band-title'
      data-slot='today-extensions'
      className='rounded-control border border-line bg-panel'
    >
      <h2
        id='today-band-title'
        className='flex items-center gap-2.5 border-b border-line px-3.5 py-2.5 text-body font-bold'
      >
        <Icons.check className='size-5 text-brand-strong' aria-hidden />
        오늘 연장 {items.length}곳
      </h2>
      <ul className='grid divide-y divide-line'>
        {items.map((item) => (
          <TodayBandRow key={item.accountPassId} item={item} today={today} />
        ))}
      </ul>
    </section>
  );
}
