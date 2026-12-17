/**
 * @module 책임: 랜딩 '다른 업체 이야기' — 다른 업체가 실제로 넣은 공고에 eatbid 값을 넣었을 때 낙찰이 늘어난 업체 수를 큰 숫자 하나와
 * 묶음 셋으로 보이고, 같은 자리에 계산 방법 한 문장을 둔다(ui-words "이 값을 넣었다면 낙찰" 줄: 재생임을 같은 자리에서 밝힌다).
 * 배수·비율을 쓰지 않고 업체 하나를 가리키지 않는 것은 사장님 결정(2026-12-13)이다. 숫자와 출처는 `landing-story.ts`가 소유한다.
 */
import { LandingBand, LandingTitle } from '@/app/(landing)/_components/landing-band';
import { LANDING_SECTION } from '@/app/(landing)/_components/landing-header';
import { STORY_GROUPS, STORY_TOTAL } from '@/app/(landing)/_utils/landing-story';

export function StorySection() {
  return (
    <LandingBand id={LANDING_SECTION.story} labelledBy='story-title' tone='surface'>
      <LandingTitle id='story-title' eyebrow='다른 업체 이야기'>
        지난 15개월 공고를 eatbid 값으로
        <br />
        다시 계산해 봤어요
      </LandingTitle>
      <p className='flex flex-wrap items-baseline gap-x-5 gap-y-2'>
        <span className='text-value font-extrabold tracking-tight tabular-nums md:text-display'>
          {`${STORY_TOTAL.firms} 중 `}
          <span className='text-brand-strong'>{STORY_TOTAL.better}</span>
        </span>
        <span className='text-title font-bold tracking-tight text-ink-2'>
          eatbid 값으로 계산하면 실제보다 낙찰 건수가 늘어나는 업체
        </span>
      </p>
      <ul className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5'>
        {STORY_GROUPS.map((group) => (
          <li key={group.who} className='flex flex-col gap-3 rounded-panel bg-panel p-6 md:p-7'>
            <p className='text-body font-bold text-ink-2'>{group.who}</p>
            <p className='flex flex-col'>
              <span className='text-body font-semibold text-ink-2 tabular-nums'>{`${group.firms} 중`}</span>
              <span className='text-value font-extrabold tracking-tight text-brand-strong tabular-nums'>
                {group.better}
              </span>
            </p>
            <p className='text-body text-ink-2'>
              eatbid 값으로 계산하면 실제보다 낙찰 건수가 늘어나는 업체
            </p>
          </li>
        ))}
      </ul>
      <p className='max-w-read text-label text-ink-2 text-pretty md:text-body'>
        2025년 9월부터 2026년 11월까지 업체마다 실제로 넣은 하한율 90% 공고에서 값만 eatbid 값으로
        바꿨어요. 다른 업체가 넣은 값과 예정가격은 그대로 두고, 그 업체 한 곳만 eatbid 값을 쓴다고
        보고 계산했어요.
      </p>
    </LandingBand>
  );
}
