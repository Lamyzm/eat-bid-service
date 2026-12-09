/**
 * @module 책임: 성적 화면 머리의 사업장 고르개("전체 · 사업장…")를 그린다. 칸이 적으면 한눈에 보이는 단추 줄로, 많으면 검색해 고르는
 * 칸으로 그린다. 어느 꼴이든 고르는 일은 주소를 바꾸는 이동이다 — 새로고침·공유해도 고른 사업장이 남는다.
 */
import Link from 'next/link';

import type { BusinessChoice } from '@/app/(workspace)/review/load-review-page';

import { BusinessCombobox } from './business-combobox';

/** 단추 줄로 그릴 칸 수의 끝(전체 포함)이다. 넘으면 한 줄에 들지 않아 머리가 두 줄이 되므로 검색 칸으로 바꾼다. */
const MAX_SEGMENTS = 5;

const SEGMENT =
  'pressable inline-flex h-9 max-w-48 items-center justify-center rounded-chip px-3 text-label font-semibold whitespace-nowrap text-ink-2 hover:text-ink-1 aria-[current=true]:bg-panel aria-[current=true]:font-bold aria-[current=true]:text-ink-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset';

export function BusinessPicker({ choices }: { readonly choices: readonly BusinessChoice[] }) {
  if (choices.length === 0) return null;
  if (choices.length > MAX_SEGMENTS) return <BusinessCombobox choices={choices} />;
  return (
    <nav
      aria-label='사업장'
      data-slot='business-picker'
      className='flex rounded-control bg-line p-1'
    >
      {choices.map((choice) => (
        <Link
          key={choice.businessId ?? 'all'}
          href={choice.href}
          scroll={false}
          aria-current={choice.selected ? 'true' : undefined}
          className={SEGMENT}
        >
          <span className='truncate'>{choice.label}</span>
        </Link>
      ))}
    </nav>
  );
}
