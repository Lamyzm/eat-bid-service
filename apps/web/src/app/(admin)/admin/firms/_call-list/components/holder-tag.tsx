/** @module 책임: 업체를 맡거나 통화 중인 담당자의 이름표를 그린다. 내 것은 파란 바탕으로 구분한다(#1689). */
import type { Holder } from '@/app/(admin)/admin/firms/_call-firm/utils/call-standing';
import { cn } from '@/shared/lib/cn';

export function HolderTag({
  holder
}: {
  readonly holder: Extract<Holder, { readonly name: string }>;
}) {
  return (
    <p
      className={cn(
        'w-fit max-w-full rounded-chip px-2 text-control font-bold break-keep wrap-anywhere text-ink-1',
        holder.mine ? 'bg-brand-weak-2' : 'bg-press'
      )}
    >
      {holder.kind === 'on-call' ? `${holder.name} 통화 중` : holder.name}
      {holder.mine ? <span className='sr-only'> (나)</span> : null}
    </p>
  );
}
