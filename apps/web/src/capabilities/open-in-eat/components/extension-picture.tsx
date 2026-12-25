/** @module 책임: 확장을 더하면 어떻게 보이는지를 그림 하나로 보인다. eaT 창에 이 공고의 학교가 떠 있고 그 옆에 eatbid 패널이 붙은 모습이다. */
import { cn } from '@/shared/lib/cn';

const FACT_LINES = ['w-26', 'w-20', 'w-29', 'w-16', 'w-23'] as const;
const PANEL_LINES = ['w-14', 'w-17', 'w-13', 'w-15'] as const;

export function ExtensionPicture({ school }: { readonly school: string }) {
  return (
    <div
      aria-hidden
      data-slot='extension-picture'
      className='rounded-control bg-(--eb-stat-eatbid-from) p-2.5'
    >
      <div className='overflow-hidden rounded-panel bg-panel'>
        <div className='flex h-6 items-center gap-1 bg-line px-2.5 text-table font-bold text-ink-2'>
          <span className='size-1.5 rounded-full bg-panel' />
          <span className='size-1.5 rounded-full bg-panel' />
          <span className='size-1.5 rounded-full bg-panel' />
          <span className='flex-1 text-center'>eaT</span>
        </div>
        <div className='grid grid-cols-[1fr_auto]'>
          <div className='grid min-w-0 content-start gap-2 p-3'>
            <p className='truncate text-table font-extrabold text-ink-1'>{school}</p>
            {FACT_LINES.map((width) => (
              <span key={width} className='flex min-w-0 gap-2'>
                <span className='h-2 w-9 shrink-0 rounded-full bg-line' />
                <span className={cn('h-2 min-w-0 shrink rounded-full bg-press', width)} />
              </span>
            ))}
          </div>
          <div className='grid w-24 content-start gap-2 bg-plot-k2 p-3'>
            <p className='text-table font-extrabold text-on-brand'>eatbid</p>
            <span className='h-5 rounded-chip bg-on-brand' />
            {PANEL_LINES.map((width) => (
              <span key={width} className={cn('h-2 rounded-full bg-(--eb-tile-open)', width)} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
