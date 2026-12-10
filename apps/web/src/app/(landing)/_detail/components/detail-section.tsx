/**
 * @module 책임: 랜딩 '공고 상세' — 개찰이 끝난 공고를 사이트에서 어떻게 보는지 그림 한 장과, 그림 속 번호 셋이 가리키는 것을 옆 목록으로
 * 보인다. 확장이 투찰 순간의 도구라면 이 구역은 개찰 뒤에 돌아보는 자리다. 끝에 사업장 성적 화면의 꼴을 붙인다(#651).
 */
import { LandingBand, LandingTitle } from '@/app/(landing)/_components/landing-band';
import { LANDING_SECTION } from '@/app/(landing)/_components/landing-header';
import { ScoreExample } from './score-example';
import { DETAIL_POINTS, SiteDetailFrame } from './site-detail-frame';

export function DetailSection() {
  return (
    <LandingBand id={LANDING_SECTION.detail} labelledBy='detail-title' tone='surface'>
      <LandingTitle id='detail-title'>
        개찰이 끝나면
        <br />
        eatbid 사이트에서 결과를 자세히 봐요
      </LandingTitle>
      <div className='grid items-start gap-12 xl:grid-cols-[minmax(0,1fr)_18rem]'>
        <SiteDetailFrame />
        <ol className='hidden gap-8 xl:sticky xl:top-28 xl:grid'>
          {DETAIL_POINTS.map((point, index) => (
            <li key={point} className='flex items-start gap-3'>
              <span
                aria-hidden
                className='flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-label font-extrabold text-on-brand'
              >
                {index + 1}
              </span>
              <p className='text-title font-bold tracking-tight text-balance'>{point}</p>
            </li>
          ))}
        </ol>
      </div>
      <ScoreExample />
    </LandingBand>
  );
}
