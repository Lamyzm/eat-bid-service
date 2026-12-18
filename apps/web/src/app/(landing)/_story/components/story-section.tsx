/**
 * @module 책임: 랜딩 '업체 사례' — 다른 업체가 실제로 넣은 공고를 AI 추천 값으로 다시 계산했을 때 낙찰 건수가 늘어나는 업체 수를 시안 L1의
 * 흩어졌다 정렬되는 카드 꼴로 보이고, 같은 자리에 계산 방법 한 문장을 둔다. 숫자는 업체 하나가 아니라 한 달 투찰 수 묶음이고 배수를 쓰지
 * 않는다(사장님 2026-12-13). 시안의 업체 얼굴 그림은 묶음이 업종이 아니라 투찰 수라 뺐다(#1099). 숫자와 출처는 `landing-story.ts`가 소유한다.
 */
import { cssVars } from '@/shared/lib/css-vars';
import { STORY_GROUPS, STORY_TOTAL } from '@/app/(landing)/_utils/landing-story';

/** 카드가 흩어져 있다가 제자리로 오는 출발점과 바탕(시안 L1 카드 셋의 값에 넷째를 더함). */
const LOOKS = [
  { dx: '-180px', dy: '60px', r: '-7deg', from: '--l1-fff4e2', to: '--l1-fffaf2' },
  { dx: '-60px', dy: '110px', r: '5deg', from: '--l1-e6f4ff', to: '--l1-f5faff' },
  { dx: '60px', dy: '80px', r: '-4deg', from: '--l1-ffebee', to: '--l1-fff6f7' },
  { dx: '180px', dy: '40px', r: '8deg', from: '--l1-fff4d6', to: '--l1-fffaea' }
] as const;

export function StorySection() {
  return (
    <section className='pad' id='s-stories' data-rail='3' data-p='' aria-labelledby='story-title'>
      <div className='wrap'>
        <p className='eyebrow'>업체 사례</p>
        <h2 className='t' id='story-title'>
          지난 15개월 공고를 AI 추천 값으로
          <br />
          다시 계산해 봤어요
        </h2>
        <p className='s num'>{`전국 ${STORY_TOTAL.firms} 가운데 ${STORY_TOTAL.better}은 AI 추천 값으로 계산하면 실제보다 낙찰 건수가 늘어나요.`}</p>
        <div className='stories'>
          {STORY_GROUPS.map((group, index) => {
            const look = LOOKS[index]!;
            return (
              <div
                key={group.who}
                className='story'
                style={cssVars({
                  '--dx': look.dx,
                  '--dy': look.dy,
                  '--r': look.r,
                  background: `linear-gradient(160deg,var(${look.from}),var(${look.to}) 70%)`
                })}
              >
                <div className='who'>
                  {group.who}
                  <span className='tag2'>15개월</span>
                </div>
                <p className='how num'>{`${group.firms} 중`}</p>
                <div className='big num'>
                  <b>{group.better}</b>
                </div>
                <div className='src'>
                  AI 추천 값으로 계산하면 실제보다 낙찰 건수가 늘어나는 업체
                </div>
              </div>
            );
          })}
        </div>
        <p className='src'>
          2025년 9월부터 2026년 11월까지 업체마다 실제로 넣은 하한율 90% 공고에서 값만 AI 추천
          값으로 바꿨어요. 다른 업체가 넣은 값과 예정가격은 그대로 두고, 그 업체 한 곳만 AI 추천
          값을 쓴다고 보고 계산했어요.
        </p>
      </div>
    </section>
  );
}
