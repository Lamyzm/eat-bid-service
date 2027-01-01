/** @module 책임: 좁은 폭에서 자리 표에 보일 품목 하나를 고르는 단추 줄을 그린다(#1600). 넓은 폭에서는 품목이 모두 보여 이 줄이 없다. */
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group';

import { SEAT_ITEMS, type SeatCell } from '../utils/present-seats';

interface ItemPickerProps {
  readonly value: SeatCell['item'];
  readonly onChange: (item: SeatCell['item']) => void;
}

export function ItemPicker({ value, onChange }: ItemPickerProps) {
  return (
    <div className='-mx-4 -my-1 overflow-x-auto px-4 py-1 @4xl/seats:hidden'>
      <ToggleGroup
        aria-label='품목'
        value={[value]}
        onValueChange={([next]) => {
          const item = SEAT_ITEMS.find((candidate) => candidate === next);
          if (item !== undefined) onChange(item);
        }}
        className='gap-1'
      >
        {SEAT_ITEMS.map((item) => (
          <ToggleGroupItem
            key={item}
            value={item}
            // 거슬러 올라와도 붙어 있는 위 머리 뒤에 서지 않는다.
            className='pressable h-10 scroll-mt-20 rounded-control bg-panel px-3 text-label font-semibold text-ink-2 hover:bg-press hover:text-ink-1 aria-pressed:bg-brand aria-pressed:text-on-brand'
          >
            {item}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}
