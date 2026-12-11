/**
 * @module 책임: 머리 검색 팔레트의 줄 하나(종류 칩·칠한 이름·곁 글·오른쪽 수)를 그린다. 줄의 모양(보통·공고 가지·모두 보기)도 여기서 고른다.
 */
import { cn } from '@/shared/lib/cn';
import { ComboboxItem } from '@/shared/ui/combobox';
import { Icons } from '@/shared/ui/icons';

import { matchRange } from '../utils/directory-text';
import type { PaletteItem } from '../utils/palette-groups';

const KIND_TEXT = { organization: '학교', area: '지역', auction: '공고' } as const;

/** 검색어가 든 자리를 칠한 이름이다. 팔레트와 검색 화면 표가 같은 표시를 쓴다. */
export function MarkedName({ name, query }: { readonly name: string; readonly query: string }) {
  const range = matchRange(name, query);
  if (range === null) return <>{name}</>;
  return (
    <>
      {name.slice(0, range.start)}
      <mark className='bg-transparent font-extrabold text-brand-strong'>
        {name.slice(range.start, range.end)}
      </mark>
      {name.slice(range.end)}
    </>
  );
}

export function PaletteRow({
  item,
  query
}: {
  readonly item: PaletteItem;
  readonly query: string;
}) {
  if (item.shape === 'more') {
    return (
      <ComboboxItem
        value={item}
        aria-label={item.label}
        className='h-10 rounded-control px-3 text-label font-semibold text-brand-strong data-highlighted:bg-press data-highlighted:text-brand-strong'
      >
        {item.name}
        <Icons.chevronRight aria-hidden className='size-4' />
      </ComboboxItem>
    );
  }
  const wide = item.meta === null;
  return (
    <ComboboxItem
      value={item}
      aria-label={item.label}
      className={cn(
        'grid gap-2 rounded-control px-3 pr-3 data-highlighted:bg-press data-highlighted:text-foreground',
        // 곁 글이 없는 줄(지역·최근 본)은 이름이 그 칸까지 쓴다. 칸을 비워 두면 긴 지역 이름이 쓸데없이 잘린다.
        wide
          ? 'grid-cols-[minmax(0,1fr)_auto]'
          : 'grid-cols-[minmax(0,1fr)_minmax(0,12.5rem)_minmax(0,11rem)] max-lg:grid-cols-[minmax(0,1fr)_minmax(0,9.5rem)_minmax(0,7rem)]',
        item.shape === 'sub' ? 'h-10 pl-8 text-label' : 'h-11 text-body'
      )}
    >
      <span className='truncate font-semibold'>
        {item.kind === null ? null : (
          <span className='me-2 rounded-chip bg-press px-1.5 align-[1px] text-label font-semibold text-ink-2 in-data-highlighted:bg-panel'>
            {KIND_TEXT[item.kind]}
          </span>
        )}
        {item.shape === 'sub' ? (
          <span aria-hidden className='me-1.5 text-ink-3'>
            └
          </span>
        ) : null}
        {item.highlight ? <MarkedName name={item.name} query={query} /> : item.name}
      </span>
      {wide ? null : (
        <span className='truncate text-label text-ink-1 tabular-nums'>{item.meta}</span>
      )}
      <span className='truncate text-end text-label font-semibold text-ink-2 tabular-nums'>
        {item.right}
      </span>
    </ComboboxItem>
  );
}
