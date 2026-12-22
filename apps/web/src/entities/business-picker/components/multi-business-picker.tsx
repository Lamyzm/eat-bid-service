/**
 * @module 책임: 홈·결과·공고 상세가 함께 쓰는 여러 곳 사업장 고르기(shadcn Popover + Command)의 단추·펼침 열림과, 펼친 동안의 체크를 언제
 * 적용하고 언제 버리는지를 맡는다(PDR-0035 결정 2, PDR-0036 결정 3, #1177). 고른 값을 주소에 쓰는 일은 부르는 화면의 몫이다.
 */
'use client';

import { useRef, useState, type ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';
import { PICK_PANEL } from '@/shared/ui/pick-panel';
import { Skeleton } from '@/shared/ui/skeleton';

import {
  appliedOnClose,
  orderPickerBusinesses,
  pendingOnOpen,
  pickerTriggerText,
  toggleAllPending,
  togglePending,
  type PickerBusiness,
  type PickerMode
} from '../utils/present-business-picker';
import { BusinessPickList } from './business-pick-list';

export interface MultiBusinessPickerProps {
  readonly mode: PickerMode;
  /** 계정의 사업장이다. 공고 상세는 이 공고에 넣은 곳(`placed`)을 함께 받는다. */
  readonly businesses: readonly PickerBusiness[];
  /** 적용된 값이다. 고른 차례대로의 사업장 id이고, 홈·결과의 빈 목록은 `전체 사업장`이다. */
  readonly value: readonly string[];
  readonly onChange: (next: readonly string[]) => void;
  /** 공고 상세 `초기화`가 돌아갈 값(대개 이 공고에 처음 넣은 내 사업장)이다. 홈·결과에는 `초기화`가 없다. */
  readonly resetValue?: readonly string[];
  /** 줄 앞 표지다. 공고 상세는 고른 차례(0부터)마다 그림의 사업장 색 점을 그린다. 고르지 않은 줄은 null을 받는다. */
  readonly marker?: (order: number | null) => ReactNode;
  readonly className?: string;
}

// 단추(시안 `.fpk-b`): 40·선 1px·반경 10·15/700. 펼쳤을 때 글자 1 색 테두리 2겹(선 1px + 고리 1px)으로 열린 단추를 보인다.
const TRIGGER =
  'flex h-10 cursor-pointer items-center gap-2 rounded-cta border border-line bg-panel pr-3 pl-3.5 text-control font-bold text-ink-1 outline-none transition-colors hover:border-line-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand aria-expanded:border-ink-1 aria-expanded:ring-1 aria-expanded:ring-ink-1 [&>svg:last-child]:size-4 [&>svg:last-child]:text-ink-2';

const TRIGGER_WIDTH = {
  account: 'min-w-49 max-w-70',
  auction: 'w-full min-w-0'
} as const;

// 펼침(시안 홈·결과 `.fpk-p` 폭 300, 공고 상세 펼침 한 꼴 `.pp`). 펼친 판은 떠 있어 아래를 밀지 않는다. 홈·결과도 300을 바닥으로 두고 긴 상호만큼
// 늘어나 1366 폭에서 이름이 잘리지 않는다(화면에 남은 폭까지). 판 높이는 화면에 남은 높이까지이고, 모자라면 목록만 줄어 머리·찾기 칸·`적용` 줄은
// 늘 보인다(부품판 판의 420 상한은 펼침 한 꼴의 머리·안내·찾기·목록 328·아래 줄을 다 담지 못한다).
const CONTENT = {
  account:
    'flex max-h-(--available-height) w-max max-w-(--available-width) min-w-75 flex-col overflow-hidden p-0',
  auction: PICK_PANEL
} as const;

/**
 * 여러 곳 사업장 고르기다. 1곳 계정은 고를 것이 없어 그리지 않는다 — 공고 상세만 기준 사업장 이름을 단추 자리에 그대로 둔다(시안 `.bf1`).
 *
 * 펼친 동안 바꾼 체크는 `적용`·바깥 누름·단추 다시 누름으로 반영하고 Esc로 버린다(시안 `firmpick.js`, 인계 요약 §1 상세). 펼침을 다시 열면
 * 적용된 값에서 시작한다.
 */
export function MultiBusinessPicker({
  mode,
  businesses,
  value,
  onChange,
  resetValue,
  marker,
  className
}: MultiBusinessPickerProps) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<readonly string[]>([]);
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const ordered = orderPickerBusinesses(mode, businesses);
  const [only] = businesses;

  if (only === undefined || (mode === 'account' && businesses.length === 1)) return null;
  if (businesses.length === 1) return <SingleBusiness name={only.name} className={className} />;

  const trigger = pickerTriggerText(mode, value, ordered);

  function commit(next: readonly string[]) {
    const applied = appliedOnClose(mode, next, ordered);
    const changed =
      applied !== null &&
      (applied.length !== value.length || applied.some((id, index) => id !== value[index]));
    if (changed) onChange(applied);
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next, details) => {
        if (next) {
          setPending(pendingOnOpen(mode, value, ordered));
          setQuery('');
        } else if (details.reason !== 'escape-key') {
          commit(pending);
        }
        setOpen(next);
      }}
    >
      <PopoverTrigger appearance='bare' className={cn(TRIGGER, TRIGGER_WIDTH[mode], className)}>
        {mode === 'account' ? <span className='sr-only'>사업장 고르기, </span> : null}
        {trigger.lead === null ? null : (
          <span className='shrink-0 text-label font-medium text-ink-3'>{trigger.lead}</span>
        )}
        <span className='flex min-w-0 flex-1 text-start'>
          <span className='min-w-0 truncate'>{trigger.text}</span>
          {trigger.rest === null ? null : (
            <span className='shrink-0 whitespace-pre'> {trigger.rest}</span>
          )}
        </span>
      </PopoverTrigger>
      <PopoverContent
        variant='kit'
        align={mode === 'account' ? 'end' : 'start'}
        sideOffset={mode === 'account' ? 6 : 8}
        initialFocus={inputRef}
        collisionAvoidance={{ fallbackAxisSide: 'none' }}
        aria-label='사업장 고르기'
        className={CONTENT[mode]}
      >
        <BusinessPickList
          mode={mode}
          businesses={ordered}
          pending={pending}
          query={query}
          onQueryChange={setQuery}
          onToggle={(businessId) => setPending((current) => togglePending(current, businessId))}
          onToggleAll={() => setPending((current) => toggleAllPending(current, ordered))}
          onApply={() => {
            commit(pending);
            setOpen(false);
          }}
          onReset={
            mode === 'auction' && resetValue !== undefined
              ? () => setPending(resetValue)
              : undefined
          }
          marker={marker}
          inputRef={inputRef}
        />
      </PopoverContent>
    </Popover>
  );
}

/** 1곳 계정의 공고 상세: 고를 것이 없어 기준 사업장 이름만 단추 꼴 칸에 둔다(시안 `.bf1`). */
function SingleBusiness({
  name,
  className
}: {
  readonly name: string;
  readonly className: string | undefined;
}) {
  return (
    <p
      className={cn(
        'flex h-10 items-center gap-2 rounded-cta border border-line px-3.5 text-control',
        className
      )}
    >
      <span className='text-label font-medium text-ink-3'>기준 사업장</span>
      <span className='min-w-0 truncate font-bold text-ink-1'>{name}</span>
    </p>
  );
}

/** 사업장 목록을 읽는 동안 단추 자리를 같은 크기로 잡는다 — 다 읽은 뒤 단추가 들어와도 옆 칸이 밀리지 않는다. */
export function MultiBusinessPickerSkeleton({ mode }: { readonly mode: PickerMode }) {
  return (
    <Skeleton
      data-slot='business-picker-skeleton'
      className={cn('h-10 rounded-cta', mode === 'account' ? 'w-49' : 'w-full')}
    />
  );
}
