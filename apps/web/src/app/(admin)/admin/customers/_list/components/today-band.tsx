/**
 * @module 책임: 목록 위 `오늘 연장 N곳` 띠를 그리고, 건마다 연장한 기간을 그 기간이 시작되기 전까지 취소한다(admin-area §7·§7.1).
 * 줄의 뼈대는 공식 `Item`이다(#883).
 */
'use client';

import type { Temporal } from '@eatbid/domain';

import { cancelAccountPass } from '@/api/operator';
import { Icons } from '@/shared/ui/icons';
import { Item, ItemActions, ItemContent } from '@/shared/ui/item';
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
    <Item
      render={<li />}
      // 공식 Item의 둥근 테두리 칸 대신 띠 안에서 아랫줄로 나뉘는 한 줄이다. 이름이 길면 줄을 넘기지 않고 말줄임한다.
      // Item의 `px-3`는 cn이 지우지 않고 남지만, Tailwind가 `ps-*`·`pe-*`를 그 뒤에 내보내 이 줄의 여백이 이긴다.
      className='min-h-12 flex-nowrap gap-3 rounded-none border-0 border-b border-line py-1 ps-9 pe-3.5 text-body last:border-b-0'
    >
      <ItemContent className='block min-w-0 flex-initial truncate'>
        <b>{item.name}</b>
        {item.nextEndsAt === null ? null : (
          <span className='tabular-nums'> 만료일 {expiryText(item.nextEndsAt, today)}</span>
        )}
      </ItemContent>
      {rejected === null ? null : (
        <span role='alert' className='text-label text-danger'>
          {rejected}
        </span>
      )}
      <ItemActions className='ms-auto'>
        <LoadingButton
          variant='ghost'
          size='sm'
          className='text-brand-strong'
          loading={command.isPending}
          onClick={() => command.mutate(undefined)}
          aria-label={`${item.name} 연장 취소`}
        >
          취소
        </LoadingButton>
      </ItemActions>
    </Item>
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
      <ul className='grid'>
        {items.map((item) => (
          <TodayBandRow key={item.accountPassId} item={item} today={today} />
        ))}
      </ul>
    </section>
  );
}
