/**
 * @module 책임: 랜딩의 왼쪽 세로 진행 눈금과 '움직임 멈춤' 단추를 둔다(시안 L1). 눈금은 구역 수만큼 그리고 켜짐은 `landing.css`의 스크롤
 * 타임라인이 정한다. 멈춤 단추는 되풀이 움직임을 멈추는 길이다 — 화면은 OS 움직임 줄이기 설정을 따르지 않으므로(사장님 2026-12-12) 이
 * 단추가 그 대신이다(WCAG 2.2.2).
 */
'use client';

import { useState } from 'react';

const SECTIONS = 9;

export function LandingMotion() {
  const [paused, setPaused] = useState(false);

  const toggle = () => {
    const next = !paused;
    setPaused(next);
    document.documentElement.toggleAttribute('data-landing-paused', next);
  };

  return (
    <>
      <div className='rail' aria-hidden='true'>
        {Array.from({ length: SECTIONS }, (_, index) => (
          <i key={index} />
        ))}
      </div>
      {/* 이름은 고정하고 눌림 상태만 바꾼다. 기호는 낭독기에서 뺀다. 좁은 창에서 글까지 보이면 단추가 화면 폭의
          1/3을 덮으므로 기호만 보인다. U+FE0E는 휴대폰이 ▶를 그림 문자로 바꾸지 않게 한다. */}
      <button className='pause' type='button' aria-pressed={paused} onClick={toggle}>
        <span aria-hidden='true'>{paused ? '▶\uFE0E ' : '❚❚ '}</span>
        <span className='max-nav:sr-only'>화면 움직임 멈춤</span>
      </button>
    </>
  );
}
