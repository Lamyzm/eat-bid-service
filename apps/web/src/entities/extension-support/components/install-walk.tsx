/**
 * @module 책임: 확장 설치 안내를 한 장씩 넘기는 화면으로 조립한다. `확장 설치` 화면과 도움말의 `#install`이 같은 부품을 쓴다(PDR-0038 결정 6,
 * #1596).
 *
 * 모든 장을 그려 두고 CSS로 하나만 보인다. 다음 장의 사진을 미리 받아 두어 넘길 때 빈 자리가 보이지 않게 하려는 것이다. 휴대폰이면 PC로 가라는
 * 안내를 먼저 보이는데, 폭과 손가락 입력을 묻는 CSS가 골라 서버가 그린 첫 그림부터 맞는다.
 */
'use client';

import type { ReactNode } from 'react';

import { EAT_SITE_URL, EXTENSION_STORE_URL } from '@/shared/lib/external-urls';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import { useIsEdge } from '../hooks/use-browser-kind';
import { useInstallWalk } from '../hooks/use-install-walk';
import {
  INSTALL_STEPS,
  installScene,
  OPEN_PANEL_COPY,
  type InstallStep
} from '../utils/install-steps';
import { CHECK_STEP, LAST_STEP, walkTo } from '../utils/install-walk';

import { EatWindow } from './eat-window';
import { InstallAdd } from './install-add';
import { InstallMap } from './install-map';
import { InstallOnPc } from './install-on-pc';
import type { PhotoTurn } from './install-photo';
import { StepSentence } from './step-sentence';
import { CheckAnswers, NarrowWalkBar, NarrowWalkStops, WideWalkBar } from './walk-bar';
import { PinFallback, StepPhoto, StepWords } from './walk-step';

import './install-walk.css';

/** 사진과 창 전체 그림을 나란히 둔 장(3~5번)이다. */
function RealSlide({
  step,
  index,
  on,
  edge,
  turn,
  children
}: {
  readonly step: InstallStep;
  readonly index: number;
  readonly on: boolean;
  readonly edge: boolean;
  readonly turn: PhotoTurn;
  readonly children?: ReactNode;
}) {
  return (
    <div data-slot='walk-real' data-on={on ? '' : undefined}>
      <section data-slot='walk-step-panel'>
        <StepWords step={step} index={index} edge={edge} />
        <StepPhoto step={step} edge={edge} turn={turn} />
      </section>
      {step.place === 'pin' && !edge ? (
        <PinFallback turn={turn} />
      ) : (
        <div data-slot='walk-map'>
          {step.place === undefined ? null : <InstallMap place={step.place} edge={edge} />}
          {children}
        </div>
      )}
    </div>
  );
}

function OpenPanelSlide({
  step,
  on,
  edge
}: {
  readonly step: InstallStep;
  readonly on: boolean;
  readonly edge: boolean;
}) {
  return (
    <div data-slot='walk-open' data-on={on ? '' : undefined}>
      <section>
        <StepWords step={step} index={LAST_STEP} edge={edge} />
        <p data-slot='open-login'>
          <StepSentence text={OPEN_PANEL_COPY.login} />
        </p>
        <a data-slot='walk-get' href={EAT_SITE_URL} target='_blank' rel='noopener noreferrer'>
          eaT 열기<span className='sr-only'> (새 탭)</span>
        </a>
        <p data-slot='open-promise'>{OPEN_PANEL_COPY.promise}</p>
      </section>
      <div data-slot='open-picture' role='img' aria-label={OPEN_PANEL_COPY.picture}>
        <EatWindow ringed />
      </div>
    </div>
  );
}

export function InstallWalk({
  titleId,
  active,
  photosFirst = false,
  back,
  done
}: {
  readonly titleId: string;
  /** 지금 보이는 화면인지다. 숨은 동안에는 글쇠를 듣지 않고 사진도 받지 않는다. */
  readonly active: boolean;
  /** 휴대폰에서 PC로 가라는 안내를 이미 보고 왔으면 켠다. */
  readonly photosFirst?: boolean;
  /** 넓은 창의 첫 장에서 이전 자리에 둘 것이다. */
  readonly back?: ReactNode;
  /** 좁은 창의 마지막 단계에서 다음 자리에 둘 것이다. */
  readonly done: ReactNode;
}) {
  const edge = useIsEdge();
  const { root, state, move, storeOpened } = useInstallWalk({ active, started: photosFirst });
  const turnOf = (index: number): PhotoTurn => {
    if (!active) return 'idle';
    return index < CHECK_STEP ? 'now' : 'next';
  };
  const [add, confirm, check, puzzle, pin, open] = INSTALL_STEPS;
  const current = INSTALL_STEPS[state.at] ?? add;

  return (
    <section
      ref={root}
      data-slot='install-walk'
      data-started={state.started ? '' : undefined}
      aria-labelledby={titleId}
    >
      <h1 id={titleId} className='sr-only'>
        확장 설치
      </h1>
      <div data-slot='walk-intro'>
        <InstallOnPc
          photos={
            <Button data-slot='install-photos' onClick={() => move(walkTo(0))}>
              사진으로 순서 보기
              <Icons.chevronRight aria-hidden='true' />
            </Button>
          }
        />
        <div data-slot='intro-picture' aria-hidden='true'>
          <EatWindow />
        </div>
      </div>
      <NarrowWalkStops state={state} move={move} />
      <div data-slot='walk-slides'>
        <div data-slot='walk-pair' data-on={state.at < CHECK_STEP ? '' : undefined}>
          <section data-slot='walk-step-panel' data-on={state.at === 0 ? '' : undefined}>
            <StepWords step={add} index={0} edge={edge} />
            <StepPhoto step={add} edge={edge} turn={turnOf(0)} />
          </section>
          <section data-slot='walk-step-panel' data-on={state.at === 1 ? '' : undefined}>
            <StepWords step={confirm} index={1} edge={edge} />
            <StepPhoto step={confirm} edge={edge} turn={turnOf(1)} />
          </section>
          <div data-slot='walk-act'>
            <InstallAdd storeUrl={EXTENSION_STORE_URL} edge={edge} onOpen={storeOpened} />
          </div>
        </div>
        <RealSlide step={check} index={2} on={state.at === 2} edge={edge} turn={turnOf(2)}>
          <div data-slot='walk-answers'>
            <CheckAnswers move={move} />
          </div>
        </RealSlide>
        <RealSlide step={puzzle} index={3} on={state.at === 3} edge={edge} turn={turnOf(3)} />
        <RealSlide step={pin} index={4} on={state.at === 4} edge={edge} turn={turnOf(4)} />
        <OpenPanelSlide step={open} on={state.at === LAST_STEP} edge={edge} />
      </div>
      <NarrowWalkBar state={state} move={move} done={done} />
      <WideWalkBar state={state} move={move} back={back} />
      {/* 처음 연 화면은 제목이 이미 읽힌다. 옮긴 뒤에만 새 단계를 읽어 준다. */}
      <p role='status' className='sr-only'>
        {state.started
          ? `${state.at + 1}번. ${installScene(current, { edge, narrow: false }).title}`
          : ''}
      </p>
    </section>
  );
}
