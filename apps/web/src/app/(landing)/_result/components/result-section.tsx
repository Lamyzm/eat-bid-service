/**
 * @module 책임: 랜딩 결과 확인 — 개찰 뒤 명단이 뜨면 우리 사업장 순위를 바로 본다는 것을 사실 한 칸과 시간 줄 넷으로 보인다(확정 시안 L1 ④). 명단 공개 시각은 eaT 실측(2026-10-10)이다.
 */
import { cssVars } from '@/shared/lib/css-vars';

export function ResultSection() {
  return (
    <section className='pad' style={{ background: 'var(--g0)' }} data-rail='4' data-p=''>
      <div className='wrap res'>
        <div>
          <p className='eyebrow'>결과 확인</p>
          <h2 className='t'>
            우리 업체의 입찰 결과와
            <br />
            지난 기록을 볼 수 있어요
          </h2>
          <p className='s'>
            <span className='ln'>누가 얼마에 넣었는지, 우리 업체는 몇 위인지</span>
            <span className='ln'>한 화면에서 확인하세요.</span>
          </p>
          <div className='fact'>
            <span className='clock'>
              <svg width='26' height='26' viewBox='0 0 24 24'>
                <circle cx='12' cy='12' r='9' style={{ fill: 'var(--l1-ff8a3d)' }} />
                <path
                  d='M12 7v5l3 2'
                  strokeWidth='2.2'
                  fill='none'
                  strokeLinecap='round'
                  style={{ stroke: 'var(--l1-ffffff)' }}
                />
              </svg>
            </span>
            <div>
              <b>명단이 올라오는 대로 보여드려요</b>
              <small>eaT 명단은 보통 개찰 후 21~24분 뒤에 공개돼요.</small>
            </div>
          </div>
        </div>
        <div className='tl'>
          <div className='ev' style={cssVars({ '--o': '.15', '--c': 'var(--l1-ff8a3d)' })}>
            <span
              className='ic'
              style={{ background: 'linear-gradient(150deg,var(--l1-fff1e4),var(--l1-ffdcbf))' }}
            >
              <svg width='22' height='22' viewBox='0 0 24 24'>
                <circle cx='12' cy='12' r='9' style={{ fill: 'var(--l1-ff8a3d)' }} />
                <path
                  d='M12 7v5l3 2'
                  strokeWidth='2.2'
                  fill='none'
                  strokeLinecap='round'
                  style={{ stroke: 'var(--l1-ffffff)' }}
                />
              </svg>
            </span>
            <div>
              <time>10:00</time>
              <b>개찰 시작</b>
              <small>○○초등학교 농산물</small>
            </div>
          </div>
          <div className='ev' style={cssVars({ '--o': '.27', '--c': 'var(--l1-3182f6)' })}>
            <span
              className='ic'
              style={{ background: 'linear-gradient(150deg,var(--l1-e6f0ff),var(--l1-cde0ff))' }}
            >
              <svg width='22' height='22' viewBox='0 0 24 24'>
                <rect
                  x='4'
                  y='3'
                  width='16'
                  height='18'
                  rx='3'
                  style={{ fill: 'var(--l1-3182f6)' }}
                />
                <rect
                  x='7'
                  y='7'
                  width='10'
                  height='2'
                  rx='1'
                  style={{ fill: 'var(--l1-ffffff)' }}
                />
                <rect
                  x='7'
                  y='11'
                  width='10'
                  height='2'
                  rx='1'
                  style={{ fill: 'var(--l1-ffffff)' }}
                />
                <rect
                  x='7'
                  y='15'
                  width='6'
                  height='2'
                  rx='1'
                  style={{ fill: 'var(--l1-ffffff)' }}
                />
              </svg>
            </span>
            <div>
              <time>10:22</time>
              <b>명단 공개</b>
              <small>참가 38곳의 금액과 순위</small>
            </div>
          </div>
          <div className='ev' style={cssVars({ '--o': '.39', '--c': 'var(--l1-3182f6)' })}>
            <span
              className='ic'
              style={{ background: 'linear-gradient(150deg,var(--l1-e6f0ff),var(--l1-cde0ff))' }}
            >
              <svg width='22' height='22' viewBox='0 0 24 24'>
                <path
                  d='M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z'
                  style={{ fill: 'var(--l1-3182f6)' }}
                />
              </svg>
            </span>
            <div>
              <time>10:22</time>
              <b>사업장 1 · 1위</b>
              <small>AI 추천값 그대로 입찰</small>
            </div>
            <div className='rk'>
              <strong className='num'>90.111%</strong>
              <span className='mut'>8,209,112원</span>
            </div>
          </div>
          <div className='ev' style={cssVars({ '--o': '.51', '--c': 'var(--l1-f5b400)' })}>
            <span
              className='ic'
              style={{ background: 'linear-gradient(150deg,var(--l1-fff7dc),var(--l1-ffeaa6))' }}
            >
              <svg width='22' height='22' viewBox='0 0 24 24'>
                <rect
                  x='3'
                  y='5'
                  width='18'
                  height='15'
                  rx='3'
                  style={{ fill: 'var(--l1-f5b400)' }}
                />
                <rect
                  x='3'
                  y='9'
                  width='18'
                  height='2'
                  opacity='.8'
                  style={{ fill: 'var(--l1-ffffff)' }}
                />
                <rect
                  x='7'
                  y='2.5'
                  width='2'
                  height='4'
                  rx='1'
                  style={{ fill: 'var(--l1-f5b400)' }}
                />
                <rect
                  x='15'
                  y='2.5'
                  width='2'
                  height='4'
                  rx='1'
                  style={{ fill: 'var(--l1-f5b400)' }}
                />
              </svg>
            </span>
            <div>
              <time>10:23</time>
              <b>다음 공고 준비</b>
              <small>11:00 마감 3건 · AI 추천값이 준비됐어요</small>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
