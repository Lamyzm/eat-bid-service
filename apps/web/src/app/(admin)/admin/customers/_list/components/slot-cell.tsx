/** @module 책임: 목록 한 줄의 사업장 수(`6/5`), 칸 초과 태그, 칸 막대를 그린다. 새 고객은 등록한 수만 보인다 — 칸 수는 계정을 켤 때 정한다. */
import type { OperatorCustomerSummary } from '@/api/operator';
import { SlotBar } from '@/app/(admin)/admin/customers/_components/slot-bar';
import {
  SLOTS_UNSET_TEXT,
  overCountOf,
  overText,
  slotCountText,
  slotReadingText
} from '@/app/(admin)/admin/customers/_utils/present-slots';
import { ToneTag } from '@/shared/ui/tone-tag';

export function SlotCell({ customer }: { readonly customer: OperatorCustomerSummary }) {
  const slots = customer.businessSlots ?? null;
  const used = customer.businessCount;
  const over = overCountOf({ slots, used });
  const unsetNote = slots === null && !customer.isNew && customer.pass.state !== 'none';
  return (
    <span className='grid justify-items-start gap-1'>
      <span className='flex h-6 items-center gap-1.5'>
        <span aria-hidden className='text-subhead font-bold tabular-nums'>
          {slotCountText({ slots, used })}
        </span>
        <span className='sr-only'>{slotReadingText({ slots, used })}</span>
        {over > 0 ? <ToneTag tone='caution'>{overText(over)}</ToneTag> : null}
      </span>
      {slots === null ? null : <SlotBar slots={slots} used={used} />}
      {unsetNote ? (
        <span aria-hidden className='text-table text-ink-3'>
          {SLOTS_UNSET_TEXT}
        </span>
      ) : null}
    </span>
  );
}
