/**
 * @module 책임: 랜딩 '지난 기록 비교' — 가입한 업체가 지난 1년 입찰을 AI 추천값과 견줘 보는 기능을 예시 업체 한 곳의 카드로 보인다. 전국 결과와
 * 계산 방법은 싣지 않는다(PDR-0054). 숫자는 실측이 아니라 지어낸 예시라 카드에 `예시`를 붙인다.
 */
import { cssVars } from '@/shared/lib/css-vars';

/** 예시 업체의 달마다 낙찰 건수(1월~12월)다. 그래프는 이것을 쌓아 그리므로 선이 줄지 않고, 합이 큰 숫자가 된다. */
const MINE = [1, 1, 2, 1, 0, 1, 2, 1, 1, 2, 1, 1] as const;
const OURS = [2, 1, 2, 2, 1, 2, 2, 2, 1, 3, 1, 2] as const;

const running = (months: readonly number[]) =>
  months.map((_, index) => months.slice(0, index + 1).reduce((sum, count) => sum + count, 0));

const mine = running(MINE);
const ours = running(OURS);
const mineTotal = mine[mine.length - 1]!;
const oursTotal = ours[ours.length - 1]!;

/** 그림의 세로 끝값이다. 끝 숫자표가 위에 붙지 않게 조금 남긴다. */
const TOP = oursTotal + 2;
const x = (index: number) => (index / (MINE.length - 1)) * 1000;
const y = (count: number) => 100 - (count / TOP) * 100;
const points = (series: readonly number[]) =>
  series.map((count, index) => `${x(index).toFixed(1)},${y(count).toFixed(2)}`);
const line = (series: readonly number[]) => `M${points(series).join(' L')}`;
const between = `${line(ours)} L${points(mine).reverse().join(' L')} Z`;

export function StorySection() {
  return (
    <section className='pad' id='s-stories' data-rail='3' data-p='' aria-labelledby='story-title'>
      <div className='wrap'>
        <p className='eyebrow'>지난 기록 비교</p>
        <h2 className='t' id='story-title'>
          우리 업체 지난 1년 입찰,
          <br />
          AI 추천값과 비교해 보세요
        </h2>
        <p className='s'>낙찰이 몇 건 차이 나는지 한눈에 볼 수 있어요.</p>
        <div className='compare'>
          <div className='who'>
            예시푸드
            <span className='tag2'>예시</span>
          </div>
          <div className='totals num'>
            <p data-series='mine'>
              <span>내 낙찰</span> <b>{mineTotal}건</b>
            </p>
            <p data-series='ours'>
              <span>AI 추천값</span> <b>{oursTotal}건</b>
            </p>
          </div>
          <div
            className='chart num'
            role='img'
            aria-label={`예시 업체의 1년 낙찰 비교: 내 낙찰 ${mineTotal}건, AI 추천값 ${oursTotal}건`}
          >
            <div className='plot'>
              <div className='drawn'>
                <svg viewBox='0 0 1000 100' preserveAspectRatio='none'>
                  <path className='gap' d={between} />
                  <path data-series='mine' d={line(mine)} />
                  <path data-series='ours' d={line(ours)} />
                </svg>
              </div>
              <span
                className='end'
                data-series='mine'
                style={cssVars({ '--at': `${y(mineTotal)}%` })}
              >
                {mineTotal}건
              </span>
              <span
                className='end'
                data-series='ours'
                style={cssVars({ '--at': `${y(oursTotal)}%` })}
              >
                {oursTotal}건
              </span>
            </div>
            <div className='months'>
              {MINE.map((_, index) => (
                <span key={index} style={cssVars({ '--at': `${x(index) / 10}%` })}>
                  {index + 1}월
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
