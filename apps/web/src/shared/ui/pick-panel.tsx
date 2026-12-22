/**
 * @module 책임: 칩·고르기 단추 아래에 뜨는 펼침 한 꼴(시안 `.pp`)의 조각 — 제목 줄, 줄 꼴, 끝 동그라미 체크, `초기화 · 적용` 줄 — 을 한 곳에 두어
 * 칩 펼침(`ChipSelect`)과 공고 상세 사업장 고르기가 같은 모양으로 그리게 한다(#1177).
 */
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

/**
 * 펼친 판 껍데기다(시안 `.pp`: 최소 224, 폭은 내용만큼 — 시안도 최대 폭을 풀었다). 긴 상호(`농업회사법인 주식회사 … 유통센터`)가 1366 폭에서 잘리지
 * 않게 판이 늘어나고, 화면에 남은 폭·높이까지만 큰다. 높이가 모자라면 목록만 줄어 제목 줄·`적용` 줄은 늘 보인다. `PopoverContent variant='kit'`에 준다.
 */
export const PICK_PANEL =
  'flex max-h-(--available-height) w-max max-w-(--available-width) min-w-56 flex-col overflow-hidden p-0';

/**
 * 펼침 목록 줄(시안 `.pp-i`: 40·반경 8·15/500, 고른 줄은 끝 동그라미 체크). cmdk는 가리키지 않은 줄에도 `data-selected="false"`를 달아
 * Command 기본 꼴이 모든 줄을 칠하므로 `false`인 줄의 바탕을 지운다. 누르는 동안은 선 색으로 한 단 진해진다.
 */
export const PICK_ROW =
  'h-10 cursor-pointer gap-2 rounded-row px-2 py-0 text-control font-medium text-ink-1 active:bg-line! data-[selected=false]:bg-transparent!';

/** 펼침 목록 판(시안 `.pp-b`: 안쪽 8, 최대 328에서 스크롤). 스크롤 막대는 아래 줄이 더 있다는 유일한 표시라 선 2 색으로 한 단 진하다. */
export const PICK_LIST =
  'max-h-82 min-h-0 overscroll-contain p-2 [&::-webkit-scrollbar-thumb]:bg-line-2';

/** 끝 동그라미 체크(시안 `.ci`). 줄의 `aria-checked`가 뜻을 말하므로 꾸밈이다. `hidden`은 하나 고르기에서 고르지 않은 줄의 빈 자리다. */
export function PickCheck({
  on,
  hidden = false
}: {
  readonly on: boolean;
  readonly hidden?: boolean;
}) {
  return (
    <span
      aria-hidden
      data-state={on ? 'on' : 'off'}
      className={cn(
        'ml-2 grid size-5 shrink-0 place-items-center rounded-full border-[1.5px]',
        on ? 'border-brand bg-brand text-on-brand' : 'border-ink-4',
        hidden && 'invisible'
      )}
    >
      {on ? <Icons.check className='size-3 [stroke-width:2.5]' /> : null}
    </span>
  );
}

/** 펼침 제목 줄(시안 `.pp-h`: 40·13/600, 오른쪽에 고른 수). */
export function PickHead({ title, count }: { readonly title: string; readonly count?: string }) {
  return (
    <div className='flex h-10 shrink-0 items-center gap-2 border-b border-line px-4 text-table font-semibold whitespace-nowrap text-ink-3'>
      <span>{title}</span>
      {count === undefined || count === '' ? null : (
        <span className='ml-auto pl-4 text-brand-strong'>{count}</span>
      )}
    </div>
  );
}

/** 목록 안 묶음 머리(시안 `.pp-g`: 32·13/600, 글이 바닥에 붙는다). */
export function PickGroup({ children }: { readonly children: ReactNode }) {
  return (
    <div
      role='presentation'
      className='flex h-8 items-end px-2 pb-1 text-table font-semibold text-ink-3'
    >
      {children}
    </div>
  );
}

/** 여러 개 고르기의 아래 줄(시안 `.pp-f`): 왼쪽 `초기화`(없을 수 있다), 오른쪽 `적용`. 고른 것이 없으면 `적용`을 막는다. */
export function PickFoot({
  onReset,
  onApply,
  applyDisabled
}: {
  readonly onReset?: () => void;
  readonly onApply: () => void;
  readonly applyDisabled: boolean;
}) {
  return (
    <div className='flex shrink-0 items-center gap-2 border-t border-line p-2'>
      {onReset === undefined ? null : (
        <Button
          variant='ghost'
          size='sm'
          onClick={onReset}
          className='h-10 cursor-pointer rounded-cta px-4 text-control font-semibold text-ink-2'
        >
          초기화
        </Button>
      )}
      <span className='flex-1' />
      <Button
        size='sm'
        disabled={applyDisabled}
        onClick={onApply}
        className='h-10 cursor-pointer rounded-cta bg-ink-1 px-4 text-control font-semibold text-background hover:bg-ink-2'
      >
        적용
      </Button>
    </div>
  );
}
