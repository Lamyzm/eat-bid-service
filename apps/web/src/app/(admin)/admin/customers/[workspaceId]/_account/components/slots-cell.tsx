/**
 * @module 책임: 하늘색 띠의 `사업장` 칸을 그린다 — 등록한 수와 칸 수, 막대, 넘은 사업장, 등록한 만큼 한 번에 늘리는 단추와 칸 수 펼침(PDR-0044).
 */
'use client';

import type { Temporal } from '@eatbid/domain';

import type { OperatorBusinessSlotsV1Response, OperatorCustomerBusiness } from '@/api/operator';
import { businessNumberText, momentText } from '@/app/(admin)/admin/_utils/operator-text';
import { TwoLines } from '@/app/(admin)/admin/customers/_components/extend-button';
import { SlotBar } from '@/app/(admin)/admin/customers/_components/slot-bar';
import { useFocusHeadingAfterVanish } from '@/app/(admin)/admin/customers/_hooks/use-focus-heading-after-vanish';
import {
  SLOTS_UNSET_TEXT,
  overCountOf,
  overText,
  slotCountText,
  slotReadingText
} from '@/app/(admin)/admin/customers/_utils/present-slots';
import { LoadingButton } from '@/shared/ui/loading-button';
import { notifyFailure } from '@/shared/ui/notify';
import { ToneTag } from '@/shared/ui/tone-tag';

import { useSetSlots, type SetSlotsCommand } from '../hooks/use-set-slots';
import { BandCell, BandValue, ON_BAND } from './band-cell';
import { SLOTS_TRIGGER_ID, SlotsPopover } from './slots-popover';

export function SlotsCell({
  read,
  businesses,
  today
}: {
  readonly read: OperatorBusinessSlotsV1Response;
  /** 등록한 차례다. 칸 수를 넘은 사업장은 뒤쪽 줄이다. */
  readonly businesses: readonly OperatorCustomerBusiness[];
  readonly today: Temporal.PlainDate;
}) {
  const command = useSetSlots(read.workspaceId);
  const { slots } = read;
  const used = read.activeBusinessCount;
  const over = overCountOf({ slots, used });
  return (
    <BandCell
      label='사업장'
      actions={
        <>
          {over > 0 && slots !== null ? (
            <WidenSlots slots={slots} used={used} command={command} />
          ) : null}
          <SlotsPopover
            read={read}
            command={command}
            today={today}
            className={over > 0 ? `w-38 ${ON_BAND}` : ON_BAND}
          />
        </>
      }
    >
      <span className='flex flex-wrap items-center gap-2'>
        <BandValue>
          <span aria-hidden>{slotCountText({ slots, used })}</span>
          <span className='sr-only'>{slotReadingText({ slots, used })}</span>
        </BandValue>
        {over > 0 ? <ToneTag tone='caution'>{overText(over)}</ToneTag> : null}
      </span>
      {slots === null ? (
        <span aria-hidden>{SLOTS_UNSET_TEXT}</span>
      ) : (
        <SlotBar slots={slots} used={used} className='my-1.5 h-2.5 w-37.5' />
      )}
      {slots === null ? null : <OverNote businesses={businesses.slice(slots)} today={today} />}
    </BandCell>
  );
}

/** 칸을 넘어 등록한 사업장 가운데 먼저 넘은 곳을 말한다. */
function OverNote({
  businesses,
  today
}: {
  readonly businesses: readonly OperatorCustomerBusiness[];
  readonly today: Temporal.PlainDate;
}) {
  const [first, ...rest] = businesses;
  if (first === undefined) return null;
  const name = first.label ?? businessNumberText(first.businessNumber);
  return (
    <span className='font-semibold break-keep text-caution tabular-nums'>
      {rest.length === 0 ? name : `${name} 외 ${rest.length}곳`} ·{' '}
      <span className='whitespace-nowrap'>{momentText(first.registeredAt, today)} 등록</span>
    </span>
  );
}

/** 등록한 사업장 수만큼 칸을 늘린다. 저장되면 이 단추가 사라지므로 초점을 곁의 `칸 수 바꾸기`로 보낸다. */
function WidenSlots({
  slots,
  used,
  command
}: {
  readonly slots: number;
  readonly used: number;
  readonly command: SetSlotsCommand;
}) {
  const markSucceeded = useFocusHeadingAfterVanish(SLOTS_TRIGGER_ID);
  return (
    <LoadingButton
      className='h-11.5 w-38 text-control'
      aria-label={`칸 늘리기, ${slots}곳에서 ${used}곳으로`}
      loading={command.isPending}
      onClick={() =>
        command.mutate(used, {
          onSuccess: markSucceeded,
          onError: () =>
            notifyFailure('칸 수를 저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.', {
              id: 'operator-slots'
            })
        })
      }
    >
      <TwoLines first='칸 늘리기' second={`${slots}곳 → ${used}곳`} onBrand />
    </LoadingButton>
  );
}
