/**
 * @module 책임: 랜딩 세 단계 무대 — 넣을 공고 → 사업장마다 다른 AI 추천 값 → eaT 옆에서 입찰금액 채우기를 글 판 셋과 화면 셋으로 겹쳐 두고, 떠 있는 칩 셋(오늘 마감·내 사업장·다음 개찰)을 둔다(확정 시안 L1 ②). 단계 바꿈은 스크롤 타임라인이 맡고 화면 그림은 낭독기에서 뺀다(글 판이 같은 말을 한다).
 */
import { StageScreens } from './stage-screens';

export function StageSection() {
  return (
    <section className='stage' id='s-stage' data-rail='2'>
      <div className='pin'>
        <div className='glow' aria-hidden='true'></div>
        <div className='glow b' aria-hidden='true'></div>
        <div className='wrap grid'>
          <h2 className='sr-only'>AI 추천 값 쓰는 세 단계</h2>
          <div className='panes'>
            <div className='pane' data-step='0'>
              <div className='steps'>
                <span className='on'>
                  <i></i>01 넣을 공고
                </span>
                <span>
                  <i></i>02 AI 추천 값
                </span>
                <span>
                  <i></i>03 eaT 옆에서
                </span>
              </div>
              <h3>
                오늘 넣을 공고만
                <br />
                마감 순서대로
              </h3>
              <p className='s'>사업장마다 참가할 수 있는 공고만 골라 드려요.</p>
            </div>
            <div className='pane' data-step='1'>
              <div className='steps'>
                <span>
                  <i></i>01 넣을 공고
                </span>
                <span className='on'>
                  <i></i>02 AI 추천 값
                </span>
                <span>
                  <i></i>03 eaT 옆에서
                </span>
              </div>
              <h3>
                사업장마다 다른
                <br />
                AI 추천 값
              </h3>
              <p className='s'>
                <span className='ln'>기초금액의 몇 %로 넣을지</span>
                <span className='ln'>공고마다 하나씩 알려드려요.</span>
              </p>
            </div>
            <div className='pane' data-step='2'>
              <div className='steps'>
                <span>
                  <i></i>01 넣을 공고
                </span>
                <span>
                  <i></i>02 AI 추천 값
                </span>
                <span className='on'>
                  <i></i>03 eaT 옆에서
                </span>
              </div>
              <h3>
                버튼 한 번이면 채워지는
                <br />
                입찰금액
              </h3>
              <p className='s'>
                <span className='ln'>eaT 화면 옆에 있는 eatbid 도우미에서 버튼만 누르면 돼요.</span>
                <span className='ln'>제출은 사장님이 직접 해요.</span>
              </p>
            </div>
          </div>
          <div className='device' aria-hidden='true'>
            <div className='chip c1'>
              <span
                className='ic'
                style={{ background: 'linear-gradient(150deg,var(--l1-e3efff),var(--l1-cfe2ff))' }}
              >
                <svg width='20' height='20' viewBox='0 0 24 24'>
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
                    y='8'
                    width='10'
                    height='2'
                    rx='1'
                    style={{ fill: 'var(--l1-ffffff)' }}
                  />
                  <rect
                    x='7'
                    y='12'
                    width='7'
                    height='2'
                    rx='1'
                    style={{ fill: 'var(--l1-ffffff)' }}
                  />
                </svg>
              </span>
              <div>
                오늘 마감<b>131건</b>
              </div>
            </div>
            <div className='chip c2'>
              <span
                className='ic'
                style={{ background: 'linear-gradient(150deg,var(--l1-fff6db),var(--l1-ffe9a8))' }}
              >
                <svg width='20' height='20' viewBox='0 0 24 24'>
                  <path d='M3 20V9l5-3v4l5-3v4l5-3v12z' style={{ fill: 'var(--l1-f5b400)' }} />
                  <rect x='6' y='14' width='3' height='3' style={{ fill: 'var(--l1-ffffff)' }} />
                  <rect x='12' y='14' width='3' height='3' style={{ fill: 'var(--l1-ffffff)' }} />
                </svg>
              </span>
              <div>
                내 사업장<b>12곳</b>
              </div>
            </div>
            <div className='chip c3'>
              <span
                className='ic'
                style={{ background: 'linear-gradient(150deg,var(--l1-ffeee2),var(--l1-ffd9bf))' }}
              >
                <svg width='20' height='20' viewBox='0 0 24 24'>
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
                다음 개찰<b>10:00</b>
              </div>
            </div>
            <div className='frame'>
              <div className='bar'>
                <i></i>
                <i></i>
                <i></i>
                <b>
                  <span className='url' data-url='site'>
                    eatbid.net
                  </span>
                  <span className='url' data-url='eat'>
                    eaT · 입찰서 작성
                  </span>
                </b>
              </div>
              <StageScreens />
              <svg className='cur' width='30' height='30' viewBox='0 0 28 28' aria-hidden='true'>
                <path
                  d='M5 3 L5 22 L10 17 L13.5 25 L17 23.5 L13.6 15.8 L20.5 15.8 Z'
                  strokeWidth='2'
                  strokeLinejoin='round'
                  style={{ fill: 'var(--l1-191f28)', stroke: 'var(--l1-ffffff)' }}
                />
              </svg>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
