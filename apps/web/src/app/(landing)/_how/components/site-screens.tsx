/**
 * @module 책임: 세 단계 무대의 앞 두 장 — eatbid 사이트의 '넣을 공고'와 '사업장마다 다른 eatbid 값' 그림을 그린다. 실제 넣을 공고 화면의
 * 줄 순서(마감 시각 → 학교·품목 → 사업장, 값은 기초금액 대비 %)를 따르고, 예시 값은 `landing-example.ts` 하나에서 읽는다.
 */
import { BrowserFrame } from '@/app/(landing)/_components/browser-frame';
import { MORE_FIRMS, VALUE_ROWS, WORK_ROWS } from '@/app/(landing)/_utils/landing-example';

const ADDRESS = 'eatbid.net · 화면 예시';
const ROW = 'grid items-center gap-3 border-b border-line py-3 last:border-b-0';

export function WorkScreen() {
  return (
    <BrowserFrame
      label={`eatbid 넣을 공고 화면 예시. 사업장 ${WORK_ROWS.length + MORE_FIRMS}곳의 오늘 넣을 공고가 마감 순서대로 보여요. 첫 줄은 ${WORK_ROWS[0].deadline} 마감 ${WORK_ROWS[0].school} ${WORK_ROWS[0].item}이에요.`}
      address={ADDRESS}
      frame='step'
    >
      <div className='flex h-108 flex-col gap-3 bg-panel px-6 py-5'>
        <p className='flex items-baseline justify-between'>
          <span className='text-title font-extrabold tracking-tight'>오늘 넣을 공고</span>
          <span className='font-semibold text-ink-2'>마감 순</span>
        </p>
        <div>
          {WORK_ROWS.map((row) => (
            <div
              key={`${row.deadline}-${row.school}`}
              className={`${ROW} grid-cols-[3.5rem_minmax(0,1fr)_auto]`}
            >
              <span className='font-extrabold tabular-nums'>{row.deadline}</span>
              <span className='min-w-0'>
                <span className='block truncate text-body font-bold'>{`${row.school} ${row.item}`}</span>
                <span className='text-ink-2 tabular-nums'>{`기초금액 ${row.base}`}</span>
              </span>
              <span className='rounded-chip bg-press px-2.5 py-1 font-semibold text-ink-2'>
                {row.firm}
              </span>
            </div>
          ))}
        </div>
      </div>
    </BrowserFrame>
  );
}

export function ValueScreen() {
  return (
    <BrowserFrame
      label={`eatbid 값 화면 예시. 공고마다 사업장별 eatbid 값이 기초금액 대비 %로 보여요. 첫 줄은 ${VALUE_ROWS[0].firm} ${VALUE_ROWS[0].value}예요.`}
      address={ADDRESS}
      frame='step'
    >
      <div className='flex h-108 flex-col gap-3 bg-panel px-6 py-5'>
        <p className='flex items-baseline justify-between'>
          <span className='text-title font-extrabold tracking-tight'>오늘의 eatbid 값</span>
          <span className='font-semibold text-ink-2'>기초금액 대비</span>
        </p>
        <div className='rounded-panel bg-brand-weak px-5 py-4'>
          <p className='font-semibold text-ink-2'>{`${VALUE_ROWS[0].firm} · ${VALUE_ROWS[0].school} ${VALUE_ROWS[0].item}`}</p>
          <p className='text-display font-extrabold tracking-tight text-brand-strong tabular-nums'>
            {VALUE_ROWS[0].value}
          </p>
        </div>
        <div>
          {VALUE_ROWS.slice(1).map((row) => (
            <div
              key={`${row.firm}-${row.school}`}
              className={`${ROW} grid-cols-[minmax(0,1fr)_auto]`}
            >
              <span className='min-w-0'>
                <span className='block truncate text-body font-bold'>{`${row.school} ${row.item}`}</span>
                <span className='text-ink-2'>{row.firm}</span>
              </span>
              <span className='text-title font-extrabold tracking-tight text-brand-strong tabular-nums'>
                {row.value}
              </span>
            </div>
          ))}
        </div>
      </div>
    </BrowserFrame>
  );
}
