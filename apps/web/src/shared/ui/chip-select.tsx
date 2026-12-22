/**
 * @module 책임: 지금 값을 보이는 칩과 그 아래 펼침 한 꼴(시안 `.tchip` + `.pp`)로 하나 또는 여럿을 고르는 칩 펼침을 shadcn Popover + Command 위에
 * 그리고, 펼친 동안 바꾼 체크를 언제 적용하고 언제 버리는지를 맡는다(#1177). 칩 글·제목·고를 것은 부르는 화면이 넘긴다.
 */
'use client';

import { Fragment, useRef, useState } from 'react';

import { cn } from '@/shared/lib/cn';
import { Command, CommandInput, CommandItem, CommandList } from '@/shared/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';

import {
  PICK_LIST,
  PICK_PANEL,
  PICK_ROW,
  PickCheck,
  PickFoot,
  PickGroup,
  PickHead
} from './pick-panel';

export interface ChipOption {
  readonly value: string;
  readonly label: string;
  /** 같은 묶음 머리 아래 모인다(시안 `.pp-g`). 바로 앞 줄과 묶음이 다를 때만 머리를 그린다. */
  readonly group?: string;
  /** 이름 뒤 흐린 짧은 말(`이 공고에 넣음`). */
  readonly note?: string;
}

interface ChipSelectBase {
  /** 펼침 제목이자 칩의 접근 이름 앞말이다(`비교 지역`). */
  readonly label: string;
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
  'pressable inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-cta border pr-2 pl-2.5 text-control font-semibold whitespace-nowrap outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand [&>svg:last-child]:text-ink-3';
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

/**
 * 칩 펼침이다. 하나 고르기는 고른 줄에만 체크가 있고 줄을 누르면 바로 적용하고 닫는다. 여러 개 고르기는 모든 줄에 체크 자리가 있고 `적용`·바깥
 * 누름·칩 다시 누름으로 반영하며 Esc로 버린다 — 사업장 고르기와 같은 규칙이다(시안 `ana.js` 펼침 한 꼴 주석).
 */
export function ChipSelect(props: ChipSelectProps) {
  const {
    label,
    triggerText,
    options,
    changed = false,
    searchPlaceholder,
    align = 'start'
  } = props;
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<readonly string[]>([]);
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  // 찾기 칸이 없으면 목록 뿌리에 초점을 둬야 방향키·Enter가 줄을 옮기고 고른다(cmdk는 뿌리에서 키를 받는다).
  const rootRef = useRef<HTMLDivElement>(null);
  const shown = options.filter((option) => matches(option, query));
  const picked = props.multiple === true ? pending : [props.value];

  // 고를 것이 없으면 칩을 그리지 않는다(사업장 고르기가 1곳 계정에 그리지 않는 것과 같다). 훅 뒤에서 돌려 훅 차례를 지킨다.
  if (options.length === 0) return null;

  function commit(next: readonly string[]) {
    if (props.multiple !== true || next.length === 0 || sameOrder(next, props.value)) return;
    props.onChange(next);
  }

  function choose(value: string) {
    if (props.multiple === true) {
      setPending((current) =>
        current.includes(value) ? current.filter((item) => item !== value) : [...current, value]
      );
      return;
    }
    if (value !== props.value) props.onChange(value);
    setOpen(false);
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next, details) => {
        if (next) {
          setPending(props.multiple === true ? props.value : []);
          setQuery('');
        } else if (details.reason !== 'escape-key') {
          commit(pending);
        }
        setOpen(next);
      }}
    >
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
          count={props.multiple === true ? props.countText?.(pending) : undefined}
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
              value={query}
              onValueChange={setQuery}
            />
          )}
          <CommandList aria-multiselectable={props.multiple === true} className={PICK_LIST}>
            {shown.map((option, index) => {
              const on = picked.includes(option.value);
              const head = option.group !== undefined && option.group !== shown[index - 1]?.group;
              return (
                <Fragment key={option.value}>
                  {head ? <PickGroup>{option.group}</PickGroup> : null}
                  <CommandItem
                    value={option.value}
                    indicator={false}
                    aria-checked={on}
                    data-checked={on}
                    onSelect={() => choose(option.value)}
                    className={cn(PICK_ROW, props.multiple !== true && on && 'font-bold')}
                  >
                    <span className='min-w-0 flex-1 truncate'>{option.label}</span>
                    {option.note === undefined ? null : (
                      <span className='shrink-0 text-table font-medium text-ink-3'>
                        {option.note}
                      </span>
                    )}
                    <PickCheck on={on} hidden={props.multiple !== true && !on} />
                  </CommandItem>
                </Fragment>
              );
            })}
            {shown.length === 0 ? (
              <p aria-hidden className='px-2 py-3.5 text-label text-ink-3'>
                검색 결과가 없어요
              </p>
            ) : null}
          </CommandList>
          <p role='status' className='sr-only'>
            {shown.length === 0 ? '검색 결과가 없어요' : ''}
          </p>
        </Command>
        {props.multiple === true ? (
          <PickFoot
            onReset={
              props.resetValue === undefined ? undefined : () => setPending(props.resetValue ?? [])
            }
            onApply={() => {
              commit(pending);
              setOpen(false);
            }}
            applyDisabled={pending.length === 0}
          />
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
