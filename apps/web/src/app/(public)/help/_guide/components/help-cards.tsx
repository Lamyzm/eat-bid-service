/**
 * @module 책임: 패널 표지 카드 묶음과 그 밖의 글 목록을 그린다. 카드는 패널에 뜬 표지를 같은 글자로 보여 사장님이 화면에서 본 것을 눈으로
 * 찾게 하고, 누르면 오른쪽 답 칸에 그 글이 열린다.
 */
import type { StateTone } from '@eatbid/state-words';

import { cn } from '@/shared/lib/cn';
import type { HelpCardGroup } from '../utils/help-cards';

import { HelpPick } from './help-selection';

// 패널 표지 그림 자리의 색이다. 사전의 표지 갈래(tone)를 따라 파랑·주의·회색만 쓴다.
const TONE_DOT: Readonly<Record<StateTone, string>> = {
  brand: 'bg-brand-weak',
  caution: 'bg-caution-weak',
  danger: 'bg-danger-weak',
  neutral: 'bg-line'
};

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
                  <span className='flex items-center gap-2.5 rounded-row bg-surface p-2.5'>
                    <span
                      aria-hidden='true'
                      className={cn('size-7 flex-none rounded-full', TONE_DOT[card.tone])}
                    />
                    <span className='text-table font-bold break-keep text-ink-1'>{card.sign}</span>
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
