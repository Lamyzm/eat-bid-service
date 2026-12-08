/**
 * @module 책임: 학교 화면의 사업장 고르개를 그린다. 고르면 주소가 바뀌고 서버가 머리 칸·그래프를 그 사업장으로 다시 그린다.
 */
import Link from 'next/link';

import type { BusinessChoice } from '../utils/present-school-summary';

const SEGMENT =
  'inline-flex h-10 items-center justify-center rounded-chip px-4 text-body font-semibold text-ink-2 hover:text-ink-1 aria-[current=true]:bg-panel aria-[current=true]:font-bold aria-[current=true]:text-ink-1';

export function BusinessPicker({ choices }: { readonly choices: readonly BusinessChoice[] }) {
  return (
    <nav
      aria-label='사업장'
      data-slot='business-picker'
      className='flex rounded-control bg-line p-1'
    >
      {choices.map((choice) => (
        <Link
          key={choice.businessId}
          href={choice.href}
          aria-current={choice.current ? 'true' : undefined}
          className={SEGMENT}
        >
          {choice.name}
        </Link>
      ))}
    </nav>
  );
}
