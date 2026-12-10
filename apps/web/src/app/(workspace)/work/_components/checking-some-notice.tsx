/**
 * @module 책임: 넣을 공고 목록 위에 넣을 지역을 아직 모르는 사업장 몇 곳의 이름과 할 일을 한 줄로 그린다(`business.checking-some`, #482).
 * 목록은 지역을 아는 사업장 몫만 싣는다 — 빠진 사업장을 말하지 않으면 그 사업장에 넣을 공고가 없는 것으로 읽힌다.
 */
import { customerStateCopy } from '@eatbid/state-words';

import { Icons } from '@/shared/ui/icons';

export function CheckingSomeNotice({ businesses }: { readonly businesses: readonly string[] }) {
  if (businesses.length === 0) return null;
  const copy = customerStateCopy('business.checking-some', { businesses });
  return (
    <section
      role='status'
      data-slot='checking-some'
      className='flex items-start gap-3 rounded-control border border-line bg-panel px-4 py-3'
    >
      <Icons.info aria-hidden className='mt-0.5 size-5 shrink-0 text-ink-3' />
      <div className='grid min-w-0 gap-0.5'>
        <p className='text-body font-semibold'>{copy.title}</p>
        {copy.detail.map((line) => (
          <p key={line} className='text-label text-pretty text-ink-2'>
            {line}
          </p>
        ))}
      </div>
    </section>
  );
}
