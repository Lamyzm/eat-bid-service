/**
 * @module 책임: 연락 조건과 빼 두는 까닭마다 켜고 끄기, 순서를 서랍 하나에 모은다. 좁은 화면에서는 보기도 여기서 바꾼다. 바꾸는 대로 뒤의 목록에 반영된다(#1676).
 */
'use client';

import { useId, type ReactNode, type Ref } from 'react';

import type { FirmListChange } from '@/app/(admin)/admin/firms/find/_utils/firm-list-search';
import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { Label } from '@/shared/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from '@/shared/ui/sheet';
import { Switch } from '@/shared/ui/switch';

import type { ConditionSwitch } from '../utils/conditions';
import type { FindView } from '../utils/find-view';
import { sortChoices } from '../utils/sort-text';

interface ConditionSheetProps {
  readonly view: FindView;
  readonly switches: readonly ConditionSwitch[];
  readonly onChange: (change: FirmListChange) => void;
  /** 처음 조건 그대로면 null이다. */
  readonly onReset: (() => void) | null;
  /** 머리의 해제 단추를 누르면 그 단추가 사라져 이 단추가 초점을 이어받는다. */
  readonly triggerRef: Ref<HTMLButtonElement>;
  /** 판의 머리에 보기 고르기가 서지 않는 좁은 화면에서만 보인다. */
  readonly viewPicker: ReactNode;
}

export function ConditionSheet({
  view,
  switches,
  onChange,
  onReset,
  triggerRef,
  viewPicker
}: ConditionSheetProps) {
  const sortId = useId();
  const countedId = useId();
  const { choices, value } = sortChoices(view);
  const counted = switches.filter(({ count }) => count !== null);
  return (
    <Sheet>
      <SheetTrigger
        ref={triggerRef}
        render={<Button variant='outline' size='sm' className='h-11' />}
      >
        조건
      </SheetTrigger>
      <SheetContent className='w-full gap-3 overflow-y-auto bg-background p-5 data-[side=right]:w-full data-[side=right]:sm:max-w-md'>
        <SheetTitle className='text-section font-extrabold'>조건</SheetTitle>
        <section aria-label='보기' className='grid gap-2 rounded-panel bg-panel p-4 md:hidden'>
          {viewPicker}
        </section>
        <section
          aria-label='목록에 보일 업체'
          className='grid divide-y divide-line rounded-panel bg-panel px-4 py-1'
        >
          {switches
            .filter(({ count }) => count === null)
            .map((item) => (
              <SwitchRow key={item.id} item={item} onChange={onChange} />
            ))}
          {counted.length === 0 ? null : (
            <p id={countedId} className='py-3 text-label text-ink-2'>
              오른쪽 숫자는 조건을 켜면 빠지는 업체 수예요
            </p>
          )}
          {counted.map((item) => (
            <SwitchRow key={item.id} item={item} describedBy={countedId} onChange={onChange} />
          ))}
        </section>
        <section className='grid gap-1.5 rounded-panel bg-panel p-4'>
          <Label htmlFor={sortId} className='text-control font-semibold'>
            순서
          </Label>
          <Select
            items={Object.fromEntries(choices.map(({ id, label }) => [id, label]))}
            value={value}
            onValueChange={(next) => {
              const sort = choices.find(({ id }) => id === next)?.sort;
              if (sort !== undefined) onChange({ sort });
            }}
          >
            <SelectTrigger id={sortId} className='w-full'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {choices.map(({ id, label }) => (
                <SelectItem key={id} value={id}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </section>
        <div className='grid grid-cols-2 gap-2'>
          <Button
            variant='outline'
            disabled={onReset === null}
            focusableWhenDisabled
            onClick={() => onReset?.()}
          >
            처음 조건으로
          </Button>
          <SheetClose render={<Button />}>{formatCount(view.listed.length, '곳')} 보기</SheetClose>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function SwitchRow({
  item: { label, on, disabled, count, toggle },
  describedBy,
  onChange
}: {
  readonly item: ConditionSwitch;
  /** 옆의 숫자가 무엇인지 적은 문장의 id다. */
  readonly describedBy?: string;
  readonly onChange: (change: FirmListChange) => void;
}) {
  return (
    <Label className='flex min-h-12 cursor-pointer items-center justify-between gap-3 py-2 text-control font-semibold has-data-disabled:cursor-default has-data-disabled:text-ink-3'>
      <span className='min-w-0 flex-1 break-keep'>{label}</span>
      {count === null ? null : (
        <span className='shrink-0 text-ink-2 tabular-nums'>{formatCount(count, '곳')}</span>
      )}
      <Switch
        checked={on}
        disabled={disabled}
        aria-describedby={describedBy}
        onCheckedChange={() => onChange(toggle)}
      />
    </Label>
  );
}
