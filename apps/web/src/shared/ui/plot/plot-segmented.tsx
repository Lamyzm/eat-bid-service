/**
 * @module 책임: 그림 띠의 분절 단추 묶음(보기·기간처럼 2~5개 중 하나)을 라디오 묶음으로 그리고, 좁은 띠에서 보기가 셋 이상이면 같은 고름을
 * 드롭다운 하나로 접는다. 늘 하나가 골라진 상태를 지킨다(screen-system §9.6).
 */
'use client';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from '@/shared/ui/dropdown-menu';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { RadioGroup, RadioGroupSegment } from '@/shared/ui/radio-group';

export interface PlotSegmentOption<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly disabled?: boolean;
}

/** 좁은 띠에서 분절 단추 대신 드롭다운으로 접는 갈래 수다(부품판 #998: 보기 셋 이상은 드롭다운 하나). */
const FOLD_AT = 3;

export function PlotSegmented<T extends string>({
  label,
  value,
  options,
  onValueChange
}: {
  /** 묶음 이름(`그림 보기`·`기간`)이다. 낭독기가 라디오들을 이 이름으로 묶어 읽는다. */
  readonly label: string;
  readonly value: T;
  readonly options: readonly PlotSegmentOption<T>[];
  readonly onValueChange: (value: T) => void;
}) {
  const pick = (next: unknown) => {
    const picked = options.find((option) => option.value === next);
    if (picked !== undefined && picked.value !== value) onValueChange(picked.value);
  };
  const segments = (
    <RadioGroup
      aria-label={label}
      value={value}
      onValueChange={pick}
      className='flex w-auto gap-0 rounded-chip'
    >
      {options.map((option) => (
        <RadioGroupSegment key={option.value} value={option.value} disabled={option.disabled}>
          {option.label}
        </RadioGroupSegment>
      ))}
    </RadioGroup>
  );
  if (options.length < FOLD_AT) return segments;
  const current = options.find((option) => option.value === value)?.label ?? '';
  // 넓은 띠는 분절 단추, 좁은 띠(`PlotBand`의 폭 질의 @md 아래)는 드롭다운 하나다. 둘 중 하나만 보이고 숨은 쪽은 낭독기에서도 빠진다.
  return (
    <>
      <div className='hidden @md/plot-band:block'>{segments}</div>
      <div className='@md/plot-band:hidden'>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button variant='chip' className='pr-1' />}
            aria-label={`${label}: ${current}`}
          >
            {current}
            <Icons.chevronDown aria-hidden='true' className='size-4 text-ink-3' />
          </DropdownMenuTrigger>
          <DropdownMenuContent className='w-max'>
            <DropdownMenuRadioGroup value={value} onValueChange={pick}>
              {options.map((option) => (
                <DropdownMenuRadioItem
                  key={option.value}
                  value={option.value}
                  disabled={option.disabled}
                >
                  {option.label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </>
  );
}
