/** @module 책임: 머리 찾기 판의 한 줄 — 종류 그림, 이름과 아래 글(친 글 강조), 공고 마감, 고른 줄의 Enter 표시 — 을 그린다(#1326). */
'use client';

import { ComboboxItem } from '@/shared/ui/combobox';
import { cn } from '@/shared/lib/cn';
import { Icons } from '@/shared/ui/icons';

import { PLACES, type PlaceKind } from '../utils/search-kinds';
import { highlightOf, type SearchOption, type SearchOptionKind } from '../utils/search-options';

function iconOf(kind: SearchOptionKind): keyof typeof Icons | null {
  if (kind === 'menu') return 'panelLeft';
  return kind in PLACES ? PLACES[kind as PlaceKind].icon : null;
}

/** 종류 그림이다. 찾는 법 안내도 같은 그림을 쓴다. */
export function KindTile({ kind }: { readonly kind: SearchOptionKind }) {
  const name = iconOf(kind);
  if (name === null) return null;
  const Icon = Icons[name];
  return (
    <span
      aria-hidden
      className='grid size-9 shrink-0 place-items-center rounded-cta bg-press text-ink-2 in-data-highlighted:bg-panel'
    >
      <Icon className='size-4' />
    </span>
  );
}

function Marked({ label, text }: { readonly label: string; readonly text: string }) {
  const part = highlightOf(label, text);
  if (part === null) return <>{label}</>;
  return (
    <>
      {part.before}
      <span className='text-brand-strong'>{part.hit}</span>
      {part.after}
    </>
  );
}

/** 고른 줄에만 보이는 Enter 표시다. PC에서는 자리를 늘 비워 두어 고른 줄이 바뀌어도 글이 밀리지 않는다. 열 수 없는 줄(`off`)은 자리만 지킨다. */
function EnterMark({ off = false }: { readonly off?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'invisible hidden size-6 shrink-0 place-items-center rounded-badge bg-panel text-table text-ink-2 lg:grid',
        !off && 'in-data-highlighted:visible'
      )}
    >
      ↵
    </span>
  );
}

const ROW = 'pr-3 text-ink-1 data-highlighted:bg-press data-highlighted:text-ink-1';

interface SearchRowProps {
  readonly option: SearchOption;
  /** 친 글이다. 이름과 공고번호에서 맞는 조각을 짙은 파랑으로 세운다. */
  readonly text: string;
}

/** 찾은 곳 한 줄이다. */
export function SearchRow({ option, text }: SearchRowProps) {
  const more = option.kind === 'more';
  return (
    <ComboboxItem
      value={option}
      disabled={option.disabled === true}
      className={cn(
        ROW,
        'min-h-13 gap-3 rounded-cta px-3 py-1.5 data-disabled:opacity-100',
        option.kind === 'waiting' && 'data-highlighted:bg-transparent'
      )}
    >
      <KindTile kind={option.kind} />
      <span className='flex min-w-0 flex-1 flex-col'>
        <span
          className={cn(
            'truncate font-semibold',
            more ? 'text-label text-brand-strong' : 'text-control text-ink-1',
            option.kind === 'waiting' && 'text-label font-normal text-ink-3'
          )}
        >
          <Marked label={option.label} text={more ? '' : text} />
        </span>
        {option.sub === null ? null : (
          <span className='truncate text-table font-normal text-ink-3 tabular-nums'>
            <Marked label={option.sub} text={option.kind === 'auction' ? text : ''} />
          </span>
        )}
      </span>
      {option.deadline === undefined ? null : (
        <span
          className={cn(
            'shrink-0 text-table tabular-nums',
            option.deadline.today ? 'font-semibold text-danger' : 'text-ink-3'
          )}
        >
          {option.deadline.text}
        </span>
      )}
      <EnterMark off={option.disabled === true} />
    </ComboboxItem>
  );
}

/** 화면 바로 가기 한 줄이다. 찾은 곳보다 낮고 가늘다. 1024 아래에서는 손가락으로 누르도록 높인다. */
export function MenuRow({ option }: { readonly option: SearchOption }) {
  return (
    <ComboboxItem
      value={option}
      aria-current={option.current === true ? 'page' : undefined}
      className={cn(
        ROW,
        'min-h-11 gap-2 rounded-cta px-3 text-label font-medium lg:min-h-10',
        option.current === true && 'text-brand-strong data-highlighted:text-brand-strong'
      )}
    >
      <span className='min-w-0 flex-1 truncate'>{option.label}</span>
      <EnterMark />
    </ComboboxItem>
  );
}

/** 옆으로 잇는 칩이다(내 사업장·다음 할 일). `strong`은 그 줄에서 먼저 누를 칩이다. */
export function ChipRow({
  option,
  strong
}: {
  readonly option: SearchOption;
  readonly strong: boolean;
}) {
  return (
    <ComboboxItem
      value={option}
      title={option.label}
      className={cn(
        'h-11 w-auto max-w-52 rounded-row px-3 pr-3 text-table font-semibold data-highlighted:ring-2 data-highlighted:ring-ring data-highlighted:ring-inset lg:h-8',
        strong
          ? 'bg-brand-weak text-brand-strong data-highlighted:bg-brand-weak data-highlighted:text-brand-strong'
          : 'bg-press text-ink-2 data-highlighted:bg-press data-highlighted:text-ink-1'
      )}
    >
      {/* 사업장 이름이 길면 줄을 넘기지 않고 끝을 줄인다. 전체 이름은 title이 말한다. */}
      <span className='min-w-0 truncate'>{option.label}</span>
    </ComboboxItem>
  );
}
