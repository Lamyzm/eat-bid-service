/**
 * @module 책임: 랜딩 "바뀌는 아침" — 위젯이 차례로 뜨고 낱말이 바뀐 뒤, 식판 카드가 화면 가득 커지며 이용 신청 글이 서는 칸이다(확정 시안 L1 ⑧). 사진 자리(A1·D1·F1·A2)는 에셋이 생길 때까지 그라데이션만 둔다.
 */
import { LandingEntryLink } from '@/app/(landing)/_components/landing-entry-link';
import type { LandingVisitor } from '@/app/(landing)/_utils/landing-entry';
import { cssVars } from '@/shared/lib/css-vars';

export function DailySection({ visitor }: { readonly visitor: LandingVisitor }) {
  return (
    <section className='daily' data-rail='7' data-z=''>
      <div className='pin'>
        <div className='dh'>
          <h2>
            아침 입찰, 이제{' '}
            <span className='swap' id='swap'>
              <span className='old' aria-hidden='true'>
                고민하지 마세요
              </span>
              <span>확인만 하세요</span>
            </span>
          </h2>
          <p className='s' style={{ marginTop: '12px' }}>
            오늘 넣을 공고와 AI 추천 값을 한눈에 볼 수 있어요.
          </p>
        </div>
        <div className='cluster' aria-hidden='true'>
          <div
            className='ph'
            style={cssVars({ '--x': '30px', '--y': '130px', '--nx': '212px', '--ny': '72px' })}
          >
            <div
              className='pic'
              style={{ background: 'linear-gradient(160deg,var(--l1-e9d6bb),var(--l1-b99368))' }}
            >
              <svg
                width='120'
                height='90'
                viewBox='0 0 120 90'
                fill='none'
                strokeWidth='3'
                strokeLinecap='round'
                strokeLinejoin='round'
                opacity='.85'
                style={{ stroke: 'var(--l1-ffffff)' }}
              >
                <rect x='22' y='14' width='76' height='48' rx='5' />
                <path d='M10 72h100l-8-10H18z' />
              </svg>
            </div>
          </div>
          <div
            className='ph'
            style={cssVars({ '--x': '270px', '--y': '170px', '--nx': '212px', '--ny': '143px' })}
          >
            <div
              className='pic'
              style={{ background: 'linear-gradient(160deg,var(--l1-7d8da0),var(--l1-3b4552))' }}
            >
              <svg
                width='130'
                height='90'
                viewBox='0 0 130 90'
                fill='none'
                strokeWidth='3'
                strokeLinejoin='round'
                opacity='.8'
                style={{ stroke: 'var(--l1-ffffff)' }}
              >
                <rect x='10' y='22' width='70' height='46' rx='3' />
                <path d='M80 34h22l14 16v18H80z' />
                <circle cx='30' cy='72' r='8' />
                <circle cx='98' cy='72' r='8' />
              </svg>
            </div>
          </div>
          <div
            className='ph hero'
            id='hero'
            style={cssVars({ '--x': '510px', '--y': '150px', '--nx': '0px', '--ny': '72px' })}
          >
            <div
              className='pic'
              style={{ background: 'linear-gradient(160deg,var(--l1-f1e4d1),var(--l1-c6a57f))' }}
            >
              <svg
                width='140'
                height='100'
                viewBox='0 0 140 100'
                fill='none'
                strokeWidth='3'
                opacity='.9'
                style={{ stroke: 'var(--l1-ffffff)' }}
              >
                <rect x='8' y='8' width='124' height='84' rx='16' />
                <rect x='18' y='18' width='48' height='34' rx='8' />
                <rect x='74' y='18' width='48' height='34' rx='8' />
                <rect x='18' y='58' width='30' height='26' rx='7' />
                <rect x='55' y='58' width='30' height='26' rx='7' />
                <rect x='92' y='58' width='30' height='26' rx='7' />
              </svg>
            </div>
            <div className='shade'></div>
          </div>
          <div
            className='ph'
            style={cssVars({ '--x': '836px', '--y': '120px', '--nx': '165px', '--ny': '286px' })}
          >
            <div
              className='pic'
              style={{ background: 'linear-gradient(160deg,var(--l1-a9b6c4),var(--l1-5d6977))' }}
            >
              <svg
                width='120'
                height='100'
                viewBox='0 0 120 100'
                fill='none'
                strokeWidth='3'
                strokeLinejoin='round'
                opacity='.8'
                style={{ stroke: 'var(--l1-ffffff)' }}
              >
                <rect x='14' y='40' width='40' height='30' rx='3' />
                <rect x='58' y='40' width='40' height='30' rx='3' />
                <rect x='36' y='10' width='40' height='30' rx='3' />
                <path d='M8 78h104' />
              </svg>
            </div>
          </div>
          <div
            className='wd'
            style={cssVars({
              '--a': 'var(--a1,0)',
              '--x': '430px',
              '--y': '-44px',
              '--nx': '0px',
              '--ny': '0px',
              background: 'linear-gradient(160deg,var(--l1-e6f0ff),var(--l1-f7faff) 70%)'
            })}
          >
            <span className='ic' style={{ background: 'var(--l1-ffffff)' }}>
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
            오늘 마감<b className='num'>131건</b>
          </div>
          <div
            className='wd'
            style={cssVars({
              '--a': 'var(--a2,0)',
              '--x': '215px',
              '--y': '-12px',
              '--nx': '165px',
              '--ny': '0px',
              background: 'linear-gradient(160deg,var(--l1-eceeff),var(--l1-f8f8ff) 70%)'
            })}
          >
            <span className='ic' style={{ background: 'var(--l1-ffffff)' }}>
              <svg width='20' height='20' viewBox='0 0 24 24'>
                <circle cx='12' cy='12' r='9' style={{ fill: 'var(--l1-5b6cff)' }} />
                <circle cx='12' cy='12' r='4.5' style={{ fill: 'var(--l1-ffffff)' }} />
                <circle cx='12' cy='12' r='2' style={{ fill: 'var(--l1-5b6cff)' }} />
              </svg>
            </span>
            AI 추천 값<b className='num'>90.111%</b>
          </div>
          <div
            className='wd'
            style={cssVars({
              '--a': 'var(--a3,0)',
              '--x': '645px',
              '--y': '-22px',
              '--nx': '0px',
              '--ny': '214px',
              background: 'linear-gradient(160deg,var(--l1-fff0e3),var(--l1-fffaf5) 70%)'
            })}
          >
            <span className='ic' style={{ background: 'var(--l1-ffffff)' }}>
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
            명단 공개<b className='num'>10:22</b>
          </div>
          <div
            className='wd'
            style={cssVars({
              '--a': 'var(--a4,0)',
              '--x': '0px',
              '--y': '-28px',
              '--nx': '0px',
              '--ny': '286px',
              background: 'linear-gradient(160deg,var(--l1-ffeaf0),var(--l1-fff8fa) 70%)'
            })}
          >
            <span className='ic' style={{ background: 'var(--l1-ffffff)' }}>
              <svg width='20' height='20' viewBox='0 0 24 24'>
                <path
                  d='M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z'
                  style={{ fill: 'var(--l1-f2557a)' }}
                />
              </svg>
            </span>
            예시<b className='num'>낙찰 3건 더</b>
          </div>
          <div
            className='wd'
            style={cssVars({
              '--a': 'var(--a5,0)',
              '--x': '850px',
              '--y': '-6px',
              '--nx': '165px',
              '--ny': '214px',
              background: 'linear-gradient(160deg,var(--l1-fff6d6),var(--l1-fffdf3) 70%)'
            })}
          >
            <span className='ic' style={{ background: 'var(--l1-ffffff)' }}>
              <svg width='20' height='20' viewBox='0 0 24 24'>
                <path d='M3 20V9l5-3v4l5-3v4l5-3v12z' style={{ fill: 'var(--l1-f5b400)' }} />
              </svg>
            </span>
            내 사업장<b className='num'>12곳</b>
          </div>
        </div>
        <div className='end' id='end'>
          <h2>
            다음 공고부터
            <br />
            AI 추천 값으로 넣어 보세요
          </h2>
          {/* 로그인한 사람의 단추는 신청이 아니라 `내 홈으로`라서 신청 안내를 그리지 않는다. 빈 높이는 `landing.css`가 단추 위 여백으로 메운다(#1269). */}
          {visitor === 'guest' ? <p>신청하면 담당자가 확인한 뒤 이용권을 드려요.</p> : null}
          <LandingEntryLink visitor={visitor} className='btn p' />
        </div>
      </div>
    </section>
  );
}
