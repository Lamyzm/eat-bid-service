/**
 * @module 책임: 지금 값을 보이는 칩과 그 아래 펼침 한 꼴(시안 `.tchip` + `.pp`)로 하나 또는 여럿을 고르는 칩 펼침을 shadcn Popover + Command 위에
 * 그리고, 펼친 동안 바꾼 체크를 언제 적용하고 언제 버리는지를 맡는다(#1177). 칩 글·제목·고를 것은 부르는 화면이 넘긴다.
 */
'use client';

import { useRef } from 'react';

import { cn } from '@/shared/lib/cn';
import { withJosa } from '@/shared/lib/josa';
import { togglePick } from '@/shared/lib/pick-order';
import { usePendingPick } from '@/shared/lib/use-pending-pick';
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from '@/shared/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';

import {
  PICK_GROUP,
  PICK_LIST,
  PICK_PANEL,
  PICK_ROW,
  PICK_SIZER,
  PickCheck,
  PickFoot,
  PickHead
} from './pick-panel';

export interface ChipOption {
  readonly value: string;
  readonly label: string;
  /** 같은 묶음 머리 아래 모인다(시안 `.pp-g`). 이어진 줄끼리 한 묶음이다. */
  readonly group?: string;
  /** 이름 뒤 흐린 짧은 말(`이 공고에 넣음`). */
  readonly note?: string;
}

interface ChipSelectBase {
  /** 펼침 제목이자 칩의 접근 이름 앞말이다(`비교 지역`). */
  readonly label: string;
  /** 고를 것의 이름이다(`품목`·`업체`). 찾아서 없을 때 `맞는 품목이 없어요`처럼 쓴다(시안 문구). */
  readonly noun: string;
  /** 칩에 보이는 지금 값이다(`비교 경남`). 화면이 짓는다. */
  readonly triggerText: string;
  readonly options: readonly ChipOption[];
  /** 기본값에서 바뀐 칩은 주 색으로 칠해(시안 `.tchip.on`) 걸린 조건이 한눈에 보이게 한다. */
  readonly changed?: boolean;
  /** 주면 펼침 맨 위에 찾기 칸을 둔다(시안은 10개 이상일 때). */
  readonly searchPlaceholder?: string;
  /** 펼침을 칩 오른쪽 끝에 맞춘다. 판 오른쪽 끝의 칩이면 `end`다. */
  readonly align?: 'start' | 'end';
  readonly className?: string;
}

interface SingleChipSelectProps extends ChipSelectBase {
  readonly multiple?: false;
  readonly value: string;
  readonly onChange: (next: string) => void;
}

interface MultiChipSelectProps extends ChipSelectBase {
  readonly multiple: true;
  /** 고른 차례대로의 값이다. */
  readonly value: readonly string[];
  readonly onChange: (next: readonly string[]) => void;
  /** `초기화`가 돌아갈 값이다. 없으면 `초기화`를 두지 않는다. */
  readonly resetValue?: readonly string[];
  /** 제목 줄 오른쪽 고른 수 글이다(`3곳 선택`). 단위가 화면마다 달라 화면이 짓는다. */
  readonly countText?: (pending: readonly string[]) => string;
}

export type ChipSelectProps = SingleChipSelectProps | MultiChipSelectProps;

// 칩(시안 `.tchip`): 40·선 1px·반경 10·15/600, 오른쪽 `⌄` 14. 바뀐 칩은 주 색 테두리·글·옅은 바탕이다.
const CHIP =
  'pressable inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-cta border pr-2 pl-2.5 text-control font-semibold whitespace-nowrap outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-brand [&>svg:last-child]:text-ink-3';
const CHIP_TONE = {
  plain: 'border-line bg-panel text-ink-1 hover:bg-surface',
  changed: 'border-brand bg-brand-weak text-brand-strong hover:bg-brand-weak-2'
} as const;

function matches(option: ChipOption, query: string): boolean {
  const needle = query.trim();
  return needle === '' || option.label.includes(needle);
}

function sameOrder(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

/** 찾은 줄을 같은 묶음끼리 이은 덩이로 나눈다. 묶음 없는 줄은 묶음 이름 없이 한 덩이다. */
function runsOf(
  options: readonly ChipOption[]
): readonly { readonly group?: string; readonly options: readonly ChipOption[] }[] {
  const runs: { group?: string; options: ChipOption[] }[] = [];
  for (const option of options) {
    const last = runs.at(-1);
    if (last !== undefined && last.group === option.group) last.options.push(option);
    else runs.push({ group: option.group, options: [option] });
  }
  return runs;
}

/**
 * 칩 펼침이다. 하나 고르기는 고른 줄에만 체크가 있고 줄을 누르면 바로 적용하고 닫는다. 여러 개 고르기는 모든 줄에 체크 자리가 있고 `적용`·바깥
 * 누름·칩 다시 누름으로 반영하며 Esc로 버린다 — 사업장 고르기와 같은 규칙이다(시안 `ana.js` 펼침 한 꼴 주석, `usePendingPick`).
 *
 * 줄의 고름은 `aria-checked`가 말한다. cmdk는 `aria-selected`를 방향키로 가리킨 한 줄에만 걸어, 여러 개 고르기에 `aria-multiselectable`을 주면
 * 낭독기가 체크된 줄을 "선택 안 됨"으로 읽는다(2회차 리뷰) — 그래서 목록에 그 속성을 주지 않는다.
 */
export function ChipSelect(props: ChipSelectProps) {
  const {
    label,
    noun,
    triggerText,
    options,
    changed = false,
    searchPlaceholder,
    align = 'start'
  } = props;
  const pick = usePendingPick<readonly string[]>({
    start: () => (props.multiple === true ? props.value : []),
    commit: (next) => {
      if (props.multiple !== true || next.length === 0 || sameOrder(next, props.value)) return;
      props.onChange(next);
    }
  });
  const inputRef = useRef<HTMLInputElement>(null);
  // 찾기 칸이 없으면 목록 뿌리에 초점을 둬야 방향키·Enter가 줄을 옮기고 고른다(cmdk는 뿌리에서 키를 받는다).
  const rootRef = useRef<HTMLDivElement>(null);
  const shown = options.filter((option) => matches(option, pick.query));
  const picked = props.multiple === true ? pick.pending : [props.value];
  const emptyText = `맞는 ${withJosa(noun, '이/가')} 없어요`;

  // 고를 것이 없으면 칩을 그리지 않는다(사업장 고르기가 1곳 계정에 그리지 않는 것과 같다). 훅 뒤에서 돌려 훅 차례를 지킨다.
  if (options.length === 0) return null;

  function choose(value: string) {
    if (props.multiple === true) {
      pick.setPending((current) => togglePick(current, value));
      return;
    }
    if (value !== props.value) props.onChange(value);
    pick.close();
  }

  function rowBody(option: ChipOption, on: boolean) {
    return (
      <>
        <span className='min-w-0 flex-1 truncate'>{option.label}</span>
        {option.note === undefined ? null : (
          <span className='shrink-0 text-table font-medium text-ink-3'>
            <span className='sr-only'>, </span>
            {option.note}
          </span>
        )}
        <PickCheck on={on} hidden={props.multiple !== true && !on} />
      </>
    );
  }

  function row(option: ChipOption) {
    const on = picked.includes(option.value);
    return (
      <CommandItem
        key={option.value}
        value={option.value}
        indicator={false}
        aria-checked={on}
        data-checked={on}
        onSelect={() => choose(option.value)}
        className={cn(PICK_ROW, props.multiple !== true && on && 'font-bold')}
      >
        {rowBody(option, on)}
      </CommandItem>
    );
  }

  return (
    <Popover open={pick.open} onOpenChange={pick.onOpenChange}>
      <PopoverTrigger
        appearance='bare'
        aria-label={`${label}: ${triggerText}`}
        className={cn(CHIP, CHIP_TONE[changed ? 'changed' : 'plain'], props.className)}
      >
        {triggerText}
      </PopoverTrigger>
      <PopoverContent
        variant='kit'
        align={align}
        sideOffset={8}
        initialFocus={searchPlaceholder === undefined ? rootRef : inputRef}
        collisionAvoidance={{ fallbackAxisSide: 'none' }}
        aria-label={label}
        className={PICK_PANEL}
      >
        <PickHead
          title={label}
          count={props.multiple === true ? props.countText?.(pick.pending) : undefined}
        />
        <Command
          ref={rootRef}
          tabIndex={-1}
          label={label}
          loop
          shouldFilter={false}
          className='min-h-0 flex-1 rounded-none! bg-transparent p-0 outline-none'
        >
          {searchPlaceholder === undefined ? null : (
            <CommandInput
              ref={inputRef}
              look='box'
              placeholder={searchPlaceholder}
              value={pick.query}
              onValueChange={pick.setQuery}
            />
          )}
          <CommandList label={label} className={PICK_LIST}>
            {runsOf(shown).map((run, index) =>
              run.group === undefined ? (
                run.options.map(row)
              ) : (
                <CommandGroup
                  key={`${run.group}-${index}`}
                  heading={run.group}
                  className={PICK_GROUP}
                >
                  {run.options.map(row)}
                </CommandGroup>
              )
            )}
            {shown.length === 0 ? (
              <p aria-hidden className='px-2 py-3.5 text-label text-ink-3'>
                {emptyText}
              </p>
            ) : null}
          </CommandList>
          {/* 찾기 결과가 0이 된 것을 화면 읽기에 알린다. 목록(listbox) 안의 글은 읽히지 않아 목록 밖에 늘 있는 알림 자리를 둔다. */}
          <p role='status' className='sr-only'>
            {shown.length === 0 ? emptyText : ''}
          </p>
        </Command>
        <div aria-hidden className={cn(PICK_SIZER, 'px-2')}>
          {options.map((option) => (
            <div key={option.value} className={cn('flex items-center font-bold', PICK_ROW)}>
              {rowBody(option, true)}
            </div>
          ))}
        </div>
        {props.multiple === true ? (
          <PickFoot
            onReset={
              props.resetValue === undefined
                ? undefined
                : () => pick.setPending(props.resetValue ?? [])
            }
            onApply={pick.apply}
            applyDisabled={pick.pending.length === 0}
          />
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
