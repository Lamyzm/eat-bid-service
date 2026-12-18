/**
 * @module 책임: 랜딩 "이런 사장님께 잘 맞아요" 카드 넷과 "가입 전 확인" 넷을 둔다(확정 시안 L1 ⑥⑦). 화면 글은 묻지 않으므로(copy:lint) 시안의 물음 머리를 답 문장으로 바꿨다.
 */
import { cssVars } from '@/shared/lib/css-vars';

export function FitSection() {
  return (
    <section className='pad' data-rail='6' data-p=''>
      <div className='wrap'>
        <p className='eyebrow'>이런 사장님께 잘 맞아요</p>
        <h2 className='t'>
          얼마에 넣을지 정하는 데<br />
          시간이 오래 걸린다면
        </h2>
        <div className='fits'>
          <div
            className='fit'
            style={cssVars({
              '--o': '.2',
              background:
                'linear-gradient(165deg,var(--l1-e4efff) 0%,var(--l1-f4f8ff) 60%,var(--l1-ffffff) 100%)'
            })}
          >
            <svg viewBox='0 0 84 84' aria-hidden='true'>
              <defs>
                <linearGradient id='gb' x1='0' y1='0' x2='0' y2='1'>
                  <stop offset='0' style={{ stopColor: 'var(--l1-5aa0ff)' }} />
                  <stop offset='1' style={{ stopColor: 'var(--l1-2369e0)' }} />
                </linearGradient>
              </defs>
              <rect x='8' y='30' width='26' height='44' rx='5' fill='url(#gb)' opacity='.55' />
              <rect x='30' y='14' width='30' height='60' rx='6' fill='url(#gb)' />
              <rect x='54' y='38' width='22' height='36' rx='5' fill='url(#gb)' opacity='.75' />
              <g opacity='.9' style={{ fill: 'var(--l1-ffffff)' }}>
                <rect x='37' y='24' width='6' height='6' rx='1.5' />
                <rect x='47' y='24' width='6' height='6' rx='1.5' />
                <rect x='37' y='36' width='6' height='6' rx='1.5' />
                <rect x='47' y='36' width='6' height='6' rx='1.5' />
                <rect x='37' y='48' width='6' height='6' rx='1.5' />
                <rect x='47' y='48' width='6' height='6' rx='1.5' />
              </g>
            </svg>
            <b>사업장이 여러 곳이에요</b>
            <span>사업장마다 값을 따로 계산하기 번거로워요</span>
          </div>
          <div
            className='fit'
            style={cssVars({
              '--o': '.27',
              background:
                'linear-gradient(165deg,var(--l1-ffeedd) 0%,var(--l1-fff7ef) 60%,var(--l1-ffffff) 100%)'
            })}
          >
            <svg viewBox='0 0 84 84' aria-hidden='true'>
              <defs>
                <linearGradient id='go' x1='0' y1='0' x2='0' y2='1'>
                  <stop offset='0' style={{ stopColor: 'var(--l1-ffb070)' }} />
                  <stop offset='1' style={{ stopColor: 'var(--l1-ff7a2a)' }} />
                </linearGradient>
              </defs>
              <rect
                x='22'
                y='10'
                width='44'
                height='56'
                rx='7'
                fill='url(#go)'
                opacity='.45'
                transform='rotate(8 44 38)'
              />
              <rect
                x='18'
                y='16'
                width='44'
                height='56'
                rx='7'
                fill='url(#go)'
                opacity='.7'
                transform='rotate(-4 40 44)'
              />
              <rect x='20' y='20' width='44' height='56' rx='7' fill='url(#go)' />
              <g style={{ fill: 'var(--l1-ffffff)' }}>
                <rect x='28' y='32' width='28' height='4' rx='2' />
                <rect x='28' y='42' width='22' height='4' rx='2' />
                <rect x='28' y='52' width='25' height='4' rx='2' />
                <rect x='28' y='62' width='16' height='4' rx='2' />
              </g>
            </svg>
            <b>공고가 많아요</b>
            <span>하루에 넣을 공고가 수십 건이에요</span>
          </div>
          <div
            className='fit'
            style={cssVars({
              '--o': '.34',
              background:
                'linear-gradient(165deg,var(--l1-eceeff) 0%,var(--l1-f6f7ff) 60%,var(--l1-ffffff) 100%)'
            })}
          >
            <svg viewBox='0 0 84 84' aria-hidden='true'>
              <defs>
                <linearGradient id='gi' x1='0' y1='0' x2='0' y2='1'>
                  <stop offset='0' style={{ stopColor: 'var(--l1-8b98ff)' }} />
                  <stop offset='1' style={{ stopColor: 'var(--l1-4d5ff0)' }} />
                </linearGradient>
              </defs>
              <circle cx='42' cy='44' r='30' fill='url(#gi)' opacity='.3' />
              <circle cx='42' cy='44' r='21' fill='url(#gi)' opacity='.6' />
              <circle cx='42' cy='44' r='11' fill='url(#gi)' />
              <circle cx='42' cy='44' r='4' style={{ fill: 'var(--l1-ffffff)' }} />
              <path
                d='M42 44 L68 14'
                strokeWidth='3.5'
                strokeLinecap='round'
                style={{ stroke: 'var(--l1-33405a)' }}
              />
              <path d='M62 12 l8 -2 -2 8z' style={{ fill: 'var(--l1-33405a)' }} />
            </svg>
            <b>값을 감으로 정해요</b>
            <span>얼마를 넣을지 매번 고민돼요</span>
          </div>
          <div
            className='fit'
            style={cssVars({
              '--o': '.41',
              background:
                'linear-gradient(165deg,var(--l1-fff4d6) 0%,var(--l1-fffaea) 60%,var(--l1-ffffff) 100%)'
            })}
          >
            <svg viewBox='0 0 84 84' aria-hidden='true'>
              <defs>
                <linearGradient id='gy' x1='0' y1='0' x2='0' y2='1'>
                  <stop offset='0' style={{ stopColor: 'var(--l1-ffd24d)' }} />
                  <stop offset='1' style={{ stopColor: 'var(--l1-f5a800)' }} />
                </linearGradient>
              </defs>
              <rect
                x='22'
                y='12'
                width='5'
                height='62'
                rx='2.5'
                style={{ fill: 'var(--l1-c08400)' }}
              />
              <path d='M27 14 h38 l-9 13 9 13 h-38z' fill='url(#gy)' />
              <circle cx='24.5' cy='11' r='5' fill='url(#gy)' />
              <ellipse
                cx='25'
                cy='75'
                rx='14'
                ry='3.5'
                opacity='.3'
                style={{ fill: 'var(--l1-f5a800)' }}
              />
            </svg>
            <b>입찰을 막 시작했어요</b>
            <span>입찰 이력이 없어도 첫 공고부터 추천받을 수 있어요</span>
          </div>
        </div>
        <p className='eyebrow' style={{ marginTop: '110px' }}>
          가입 전 확인
        </p>
        <h2 className='t' style={{ fontSize: '36px' }}>
          가입 전에 이것만 확인하세요
        </h2>
        <div className='check'>
          <div className='ck'>
            <span className='ci'>
              <svg width='16' height='16' viewBox='0 0 24 24'>
                <path
                  d='M5 12.5l4.5 4.5L19 7.5'
                  strokeWidth='3'
                  fill='none'
                  strokeLinecap='round'
                  strokeLinejoin='round'
                  style={{ stroke: 'var(--l1-3182f6)' }}
                />
              </svg>
            </span>
            <div>
              <b>자동으로 입찰하지 않아요</b>
              <span>입찰금액 칸만 채워 드려요. 제출은 사장님이 직접 해요.</span>
            </div>
          </div>
          <div className='ck'>
            <span className='ci'>
              <svg width='16' height='16' viewBox='0 0 24 24'>
                <path
                  d='M5 12.5l4.5 4.5L19 7.5'
                  strokeWidth='3'
                  fill='none'
                  strokeLinecap='round'
                  strokeLinejoin='round'
                  style={{ stroke: 'var(--l1-3182f6)' }}
                />
              </svg>
            </span>
            <div>
              <b>쓰던 프로그램과 같이 써도 돼요</b>
              <span>같은 공고에서 쓰던 값과 AI 추천 값을 나란히 비교해 보세요.</span>
            </div>
          </div>
          <div className='ck'>
            <span className='ci'>
              <svg width='16' height='16' viewBox='0 0 24 24'>
                <path
                  d='M5 12.5l4.5 4.5L19 7.5'
                  strokeWidth='3'
                  fill='none'
                  strokeLinecap='round'
                  strokeLinejoin='round'
                  style={{ stroke: 'var(--l1-3182f6)' }}
                />
              </svg>
            </span>
            <div>
              <b>사업장 정보는 내 계정에서만 봐요</b>
              <span>등록한 사업장과 추천 값은 내 계정에서만 볼 수 있어요.</span>
            </div>
          </div>
          <div className='ck'>
            <span className='ci'>
              <svg width='16' height='16' viewBox='0 0 24 24'>
                <path
                  d='M5 12.5l4.5 4.5L19 7.5'
                  strokeWidth='3'
                  fill='none'
                  strokeLinecap='round'
                  strokeLinejoin='round'
                  style={{ stroke: 'var(--l1-3182f6)' }}
                />
              </svg>
            </span>
            <div>
              <b>크롬 확장은 보고 있는 eaT 화면만 읽어요</b>
              <span>
                공고, 입찰서, 개찰 결과 화면만 읽어요. 버튼을 누를 때만 입찰금액 칸을 채우고, 제출은
                하지 않아요.
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
