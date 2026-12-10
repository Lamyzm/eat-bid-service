/**
 * @module 책임: 랜딩 '공고 상세' 구역 끝에서 사업장 성적 화면이 어떤 꼴인지(내 값·eatbid 값 막대 두 줄, 기간, 기준 날짜)만 보인다(#651).
 * 건수는 그리지 않는다 — 지어낸 숫자로 한쪽이 더 딴 그림은 실적 주장이 되고, 같게 그리면 "똑같네"로 읽힌다(2026-12-11 사장님 결정).
 * 그래서 숫자 자리와 막대는 점선 테두리 칸으로만 그린다 — 채운 회색 칸은 화면이 '읽는 중'일 때 쓰는 뼈대 모양이라 덜 뜬 화면처럼 보인다.
 */
import { BrowserFrame } from '@/app/(landing)/_components/browser-frame';
import { EXAMPLE_FIRM } from '@/app/(landing)/_utils/landing-example';

const LABEL = `eatbid 사이트 성적 화면 예시. ${EXAMPLE_FIRM}이 최근 3개월 동안 eatbid 값과 내 값의 낙찰 수가 두 줄로 나란히 나와요. 건수 자리는 비워 둔 예시예요. 아래에 기준 날짜와 개찰 기간이 적혀 있어요.`;

const ROWS = [
  { name: 'eatbid 값', ours: true },
  { name: '내 값', ours: false }
] as const;

export function ScoreExample() {
  return (
    <div className='grid items-center gap-6 md:grid-cols-2 md:gap-12'>
      <div>
        <h3 className='text-title font-bold tracking-tight text-balance lg:text-value'>
          사업장별 낙찰 성적을 최근 3개월 기준으로 보여 드려요
        </h3>
        <p className='mt-3 text-body text-ink-2 text-pretty'>
          eatbid 값과 내 값의 낙찰 수를 나란히 볼 수 있어요.
        </p>
      </div>
      <BrowserFrame label={LABEL} address='eatbid · 성적 · 화면 예시'>
        <div className='grid gap-5 p-5'>
          <p className='text-title font-extrabold tracking-tight'>
            {EXAMPLE_FIRM}
            <span className='ms-1.5 text-label font-semibold tracking-normal text-ink-2'>
              최근 3개월 성적
            </span>
          </p>
          <div>
            <p className='text-body font-bold'>낙찰 건수</p>
            <ul className='mt-4 grid gap-4'>
              {ROWS.map((row) => (
                <li key={row.name} className='grid gap-1.5'>
                  <p className='flex items-center justify-between gap-3'>
                    <span
                      className={
                        row.ours ? 'font-semibold text-brand-strong' : 'font-semibold text-ink-2'
                      }
                    >
                      {row.name}
                    </span>
                    {/* 건수 자리다. 숫자를 그리지 않으려고 빈 칸으로 둔다. */}
                    <span className='h-5 w-12 rounded-chip border border-dashed border-ink-3' />
                  </p>
                  <span className='block h-4 rounded-chip border border-dashed border-ink-3' />
                </li>
              ))}
            </ul>
          </div>
          <p className='border-t border-line pt-4 text-ink-2'>
            2026년 12월 1일 기준, 9월부터 11월까지 개찰된 공고예요.
          </p>
        </div>
      </BrowserFrame>
    </div>
  );
}
