/**
 * @module 책임: 칩·고르기 단추 아래에 뜨는 펼침 한 꼴(시안 `.pp`)의 조각 — 제목 줄, 줄 꼴, 끝 동그라미 체크, `초기화 · 적용` 줄 — 을 한 곳에 두어
 * 칩 펼침(`ChipSelect`)과 공고 상세 사업장 고르기가 같은 모양으로 그리게 한다(#1177).
 */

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

/**
 * 펼침 목록 판(시안 `.pp-b`: 안쪽 8, 최대 400에서 스크롤 — 같은 파일 뒤 줄의 400이 앞 줄 328을 덮는다). 스크롤 막대는 아래 줄이 더 있다는 유일한
 * 표시라 선 2 색으로 한 단 진하다.
 */
export const PICK_LIST =
  'max-h-100 min-h-0 overscroll-contain p-2 [scrollbar-gutter:stable] [&::-webkit-scrollbar-thumb]:bg-line-2';

/**
 * 펼침 폭 받침이다. 고를 것 전부를 같은 줄 꼴로 보이지 않게(높이 0) 그려 판 폭(`w-max`)이 늘 가장 긴 줄에 맞는다 — 판 폭이 지금 보이는 줄로만
 * 정해지면 찾기 칸에 글자를 넣을 때마다 판이 줄어 찾기 칸이 손 밑에서 움직인다(2회차 리뷰, 화면 고정 규칙). 크기를 JS로 재지 않는다. 목록과 같은
 * 스크롤 막대 자리(`scrollbar-gutter`)를 잡아 막대가 생기고 사라져도 폭이 같다.
 */
export const PICK_SIZER =
  'pointer-events-none invisible h-0 shrink-0 overflow-y-hidden [scrollbar-gutter:stable]';

/**
 * 끝 동그라미 체크(시안 `.ci`). 줄의 `aria-checked`가 뜻을 말하므로 꾸밈이다. `mixed`는 `전체` 줄의 일부 고름(가로줄), `hidden`은 하나 고르기에서
 * 고르지 않은 줄의 빈 자리다.
 */
export function PickCheck({
  on,
  mixed = false,
  hidden = false
}: {
  readonly on: boolean;
  readonly mixed?: boolean;
  readonly hidden?: boolean;
}) {
  const state = on ? 'on' : mixed ? 'mixed' : 'off';
  return (
    <span
      aria-hidden
      data-state={state}
      className={cn(
        'ml-2 grid size-5 shrink-0 place-items-center rounded-full border-[1.5px]',
        state === 'on' && 'border-brand bg-brand text-on-brand',
        state === 'mixed' && 'border-brand bg-panel',
        state === 'off' && 'border-ink-4',
        hidden && 'invisible'
      )}
    >
      {state === 'on' ? <Icons.check className='size-3 [stroke-width:2.5]' /> : null}
      {state === 'mixed' ? <span className='h-0.5 w-2 rounded-full bg-brand' /> : null}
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

/**
 * 목록 안 묶음(시안 `.pp-g`: 머리 32·13/600, 글이 바닥에 붙는다). `CommandGroup`에 준다 — cmdk 묶음은 머리를 묶음 이름으로 읽혀
 * 목록 안에 역할 없는 글을 두지 않는다(2회차 리뷰).
 */
export const PICK_GROUP =
  'p-0 **:[[cmdk-group-heading]]:flex **:[[cmdk-group-heading]]:h-8 **:[[cmdk-group-heading]]:items-end **:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:pt-0 **:[[cmdk-group-heading]]:pb-1 **:[[cmdk-group-heading]]:text-table **:[[cmdk-group-heading]]:font-semibold **:[[cmdk-group-heading]]:text-ink-3';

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
