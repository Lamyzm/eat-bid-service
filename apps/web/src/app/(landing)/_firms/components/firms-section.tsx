/**
 * @module 책임: 랜딩 '사업장이 여러 곳이라면' — 한 계정에 사업장을 여럿 두고 사업장마다 다른 값을 받는다는 것을 사업장 줄 그림으로 보인다.
 * 고객은 사업장을 여럿 가진 한 사람이다(2026-11-17 사장님). 요금 방식이 정해지기 전이라 이용권 수는 말하지 않는다(2026-12-18).
 */
import { LandingBand, LandingTitle } from '@/app/(landing)/_components/landing-band';
import { FIRM_ROWS, MORE_FIRMS } from '@/app/(landing)/_utils/landing-example';

export function FirmsSection() {
  return (
    <LandingBand
      labelledBy='firms-title'
      tone='surface'
      className='items-center lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16'
    >
      <div className='flex flex-col gap-6'>
        <LandingTitle id='firms-title' eyebrow='사업장이 여러 곳이라면'>
          사업장마다 다른 값을
          <br />한 계정에서 모두
        </LandingTitle>
        <p className='text-body text-ink-2 text-pretty'>
          사업장마다 지역과 넣는 공고가 달라서 eatbid 값도 따로 나와요.
        </p>
      </div>
      <ul
        aria-label={`사업장 ${FIRM_ROWS.length + MORE_FIRMS}곳 예시`}
        className='rounded-panel bg-panel px-6 py-2'
      >
        {FIRM_ROWS.map((row) => (
          <li
            key={row.firm}
            className='grid grid-cols-[minmax(0,1fr)_8rem_6rem] items-center gap-3 border-b border-line py-4'
          >
            <span className='truncate text-body font-bold'>{row.firm}</span>
            <span className='text-body text-ink-2'>{row.area}</span>
            <span className='text-end text-body font-bold text-brand-strong tabular-nums'>
              {row.today}
            </span>
          </li>
        ))}
        <li className='py-4 text-body text-ink-2'>{`사업장 ${MORE_FIRMS}곳 더`}</li>
      </ul>
    </LandingBand>
  );
}
