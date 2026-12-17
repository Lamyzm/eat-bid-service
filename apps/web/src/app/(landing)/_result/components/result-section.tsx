/**
 * @module 책임: 랜딩 '결과 확인' — 개찰 뒤 eaT 명단이 올라오면 우리 사업장의 순위를 바로 본다는 것을 시간 줄 넷으로 보인다. 분석 화면은
 * 방법이 읽혀 넣지 않고 결과 한 장면만 둔다(확정 와이어 L1, 사장님 2026-12-13). 명단이 올라오는 시각은 eaT 실측이다(2026-10-10).
 */
import { LandingBand, LandingTitle } from '@/app/(landing)/_components/landing-band';
import { RESULT_EVENTS } from '@/app/(landing)/_utils/landing-example';

export function ResultSection() {
  return (
    <LandingBand
      labelledBy='result-title'
      className='items-center lg:grid-cols-[minmax(0,30rem)_minmax(0,1fr)] lg:gap-16'
    >
      <div className='flex flex-col gap-6'>
        <LandingTitle id='result-title' eyebrow='결과 확인'>
          명단이 뜨면 바로 보는
          <br />
          우리 사업장 순위
        </LandingTitle>
        <p className='text-body text-ink-2 text-pretty'>
          누가 얼마에 넣었는지, 우리 사업장이 몇 위인지 한 화면에서 볼 수 있어요.
        </p>
        <p className='flex flex-col gap-1 rounded-panel bg-surface px-6 py-5'>
          <span className='text-title font-extrabold tracking-tight tabular-nums'>
            개찰 뒤 21분에서 24분 사이
          </span>
          <span className='text-label text-ink-2'>
            eaT 명단이 보통 이때 올라와요. 올라오는 대로 보여 드려요.
          </span>
        </p>
      </div>
      <ol aria-label='개찰부터 명단까지 시간 순서 예시' className='flex flex-col gap-3'>
        {RESULT_EVENTS.map((event) => (
          <li
            key={`${event.time}-${event.title}`}
            className='grid grid-cols-[3.75rem_minmax(0,1fr)_auto] items-center gap-4 rounded-panel border border-line bg-panel px-5 py-4'
          >
            <span className='font-extrabold text-ink-2 tabular-nums'>{event.time}</span>
            <span className='min-w-0'>
              <span className='block text-body font-bold'>{event.title}</span>
              <span className='text-label text-ink-2 tabular-nums'>{event.detail}</span>
            </span>
            {event.mark === null ? null : (
              <span className='text-value font-extrabold tracking-tight text-brand-strong'>
                {event.mark}
              </span>
            )}
          </li>
        ))}
      </ol>
    </LandingBand>
  );
}
