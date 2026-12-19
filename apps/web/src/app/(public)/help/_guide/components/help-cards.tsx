/**
 * @module 책임: 패널 표지 카드 묶음과 그 밖의 글 목록을 그린다. 카드는 패널에 뜬 표지를 같은 글자로 보여 사장님이 화면에서 본 것을 눈으로
 * 찾게 하고, 누르면 오른쪽 답 칸에 그 글이 열린다.
 */
import { Suspense } from 'react';

import { cn } from '@/shared/lib/cn';
import type { HelpCardGroup } from '../utils/help-cards';

import { HelpPick } from './help-selection';
import { PassEndingSign } from './pass-ending-sign';

const pickRing =
  'pressable outline-none ring-1 ring-line hover:bg-surface focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=true]:ring-2 aria-[current=true]:ring-brand';

export function HelpCardGroups({ groups }: { readonly groups: readonly HelpCardGroup[] }) {
  return (
    // 넓은 창에서는 묶음이 옆으로 늘어서 안쪽 빈 칸을 채운다(1920 둘, 2560 넷). 1366에서는 한 줄기다.
    <div className='grid grid-cols-[repeat(auto-fill,minmax(min(100%,31rem),1fr))] items-start gap-x-6 gap-y-7'>
      {groups.map((group, index) => (
        <section key={group.title} aria-labelledby={`help-group-${index}`} className='grid gap-2.5'>
          <h2 id={`help-group-${index}`} className='px-0.5 text-label font-bold text-ink-1'>
            {group.title}
          </h2>
          <ul className='grid grid-cols-[repeat(auto-fill,minmax(min(100%,14rem),1fr))] gap-2.5'>
            {group.cards.map((card) => (
              <li key={card.id} className='grid'>
                <HelpPick
                  id={card.id}
                  className={cn(
                    pickRing,
                    'grid min-h-29 content-start gap-2.5 rounded-panel bg-panel p-3.5'
                  )}
                >
                  {/* 패널 판처럼 회색 바탕에 표지 글만 둔다. 패널은 이 표지들에 그림을 그리지 않아 카드에도 두지 않는다. */}
                  <span className='rounded-row bg-surface px-3 py-2.5 text-table font-bold break-keep text-ink-1'>
                    {card.sign ?? (
                      // 오늘 날짜로 만드는 표지다. 기다리는 동안 같은 폭의 보이지 않는 글을 두어 카드가 흔들리지 않게 한다.
                      <Suspense
                        fallback={<span className='invisible tabular-nums'>00-00 만료</span>}
                      >
                        <PassEndingSign />
                      </Suspense>
                    )}
                  </span>
                  <span className='text-table text-ink-3'>{card.where}</span>
                </HelpPick>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function HelpOtherArticles({
  articles
}: {
  readonly articles: readonly { readonly id: string; readonly title: string }[];
}) {
  return (
    <section aria-labelledby='help-other' className='grid gap-2.5'>
      <h2 id='help-other' className='px-0.5 text-label font-bold text-ink-1'>
        기타
      </h2>
      <ul className='flex flex-wrap gap-2'>
        {articles.map((article) => (
          <li key={article.id}>
            <HelpPick
              id={article.id}
              className={cn(
                pickRing,
                'inline-flex h-nav items-center rounded-nav bg-panel px-3.5 text-label font-semibold text-ink-1'
              )}
            >
              {article.title}
            </HelpPick>
          </li>
        ))}
      </ul>
    </section>
  );
}
