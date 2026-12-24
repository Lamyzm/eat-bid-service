/**
 * @module 책임: 값이 바뀔 때 자리마다 굴러가며 바뀌는 숫자를 그리는 유일한 부품이다. `@number-flow/react`는 이 파일만 import하고
 * (`lint:web-boundaries`), 자릿수·소수·단위는 숫자 표기의 주인(`shared/lib/number-format`)이 정한다(ADR 0129 결정 5).
 *
 * 보통 때는 다 맞춘 글자 그대로이고, 굴러가는 동안에만 그 위에 NumberFlow를 겹친다. 자리를 정하는 것은 늘 보통 글자라 자릿수가 바뀌어도 옆과 아래가
 * 굴러가는 숫자를 따라 밀리지 않고, 읽기 도구와 복사는 굴러가는 중에도 최종 값만 읽는다. OS 움직임 줄이기 설정은 따르지 않는다(#863).
 */
'use client';

import type { ElapsedMilliseconds } from '@eatbid/domain';
import NumberFlow, { useIsSupported, type NumberFlowProps } from '@number-flow/react';
import { useEffect, useLayoutEffect, useState, type CSSProperties } from 'react';

import { cn } from '@/shared/lib/cn';
import {
  flowRuns,
  formatFlowNumber,
  type FlowNumberKind,
  type NumberRun
} from '@/shared/lib/number-format';
import { flowNumberTime } from '@/shared/lib/time-policy';

import './flow-number.css';

/** 처음에 빠르고 끝에 천천히 선다. 펼침판이 자리를 옮기는 곡선(`board-tile.tsx`)과 같아 함께 움직여도 따로 놀지 않는다. */
const SPIN = { duration: flowNumberTime.roll, easing: 'cubic-bezier(0.25, 0.95, 0.25, 1)' };
const FADE = { duration: flowNumberTime.fade, easing: 'ease-out' };
const SETTLE: ElapsedMilliseconds = flowNumberTime.settle;

/** 앞 글에 없던 숫자는 값이 같아도 자리마다 한 바퀴를 돌아 제자리에 선다. 0에서 올리면 맞지 않는 수가 잠깐 보인다. */
const WHOLE_TURN: NonNullable<NumberFlowProps['plugins']> = [
  {
    getDelta: (value: number, previous: number, digit: { readonly length: number }) =>
      value === previous ? digit.length : undefined
  }
];

/** `from`은 앞 글이다. */
type Flow =
  | { readonly phase: 'still'; readonly text: string }
  /** 처음 보이는 숫자다. 서버가 그린 글에서부터 CSS가 굴려, 화면 코드가 늦게 붙어도 첫 프레임부터 돈다. */
  | { readonly phase: 'arrive'; readonly text: string }
  /** 앞 숫자를 NumberFlow에 먼저 세운다. 이 모습은 그려지기 전에 `rolling`으로 넘어간다. */
  | { readonly phase: 'set'; readonly next: string; readonly from: string }
  | { readonly phase: 'rolling'; readonly text: string; readonly from: string }
  /** 숫자가 한 칸 밀려 바뀐다. `roll`이 `digits`가 아닌 자리와 굴릴 수 없는 브라우저(지원 하한 Chrome 109)다. */
  | { readonly phase: 'step'; readonly text: string; readonly from: string };

function useFlow(text: string, arrive: boolean, roll: Roll): Flow {
  const canRoll = useIsSupported() && roll === 'digits';
  const [flow, setFlow] = useState<Flow>({ phase: arrive ? 'arrive' : 'still', text });

  const shown = flow.phase === 'set' ? flow.next : flow.text;
  if (text !== shown)
    setFlow(
      canRoll ? { phase: 'set', next: text, from: shown } : { phase: 'step', text, from: shown }
    );
  // 구르기 전에 자격을 잃었다(칸을 여닫았다). 표지만 남겨 두면 숨었다 다시 보일 때 돈다.
  else if (flow.phase === 'arrive' && !arrive) setFlow({ phase: 'still', text });

  useLayoutEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- NumberFlow는 이미 문서에 붙은 앞 값이 새 값으로 바뀔 때만 움직인다. 두 번 그리되 그 사이를 화면에 내지 않는다.
    if (flow.phase === 'set') setFlow({ phase: 'rolling', text: flow.next, from: flow.from });
  }, [flow]);

  useEffect(() => {
    if (flow.phase === 'still' || flow.phase === 'set') return;
    const timer = window.setTimeout(() => setFlow({ phase: 'still', text: flow.text }), SETTLE);
    return () => window.clearTimeout(timer);
  }, [flow]);

  return flow;
}

/**
 * `step`은 숫자를 통째로 한 칸 밀고, `digits`는 자리마다 굴린다(NumberFlow). 칸과 판의 주인공 숫자만 `digits`다. 자리마다 굴리면 자리 하나가 프레임마다
 * 스타일을 새로 셈하는 요소 열 개라, 막대 위 숫자처럼 수십 개가 한꺼번에 바뀌는 자리까지 굴리면 화면이 끊긴다(#1289).
 *
 * `places`는 바뀐 자리만 한 칸 민다. 초를 세는 시계처럼 쉬지 않고 바뀌는 숫자에 준다. `digits`로 10분을 세면 그동안 CPU를 계속 쓴다.
 */
type Roll = 'digits' | 'step' | 'places';

interface FlowTextProps {
  /** 다 맞춘 글이다(`number-format`의 표기 함수가 낸 글자나 그 글자가 든 짧은 문장). */
  readonly children: string;
  /** 처음 보일 때 자리마다 한 바퀴 돌아 제자리에 선다. 칸의 주인공 숫자에만 준다. 붙은 뒤에 바꿔도 다시 굴리지 않는다. */
  readonly arrive?: boolean;
  readonly roll?: Roll;
  readonly className?: string;
}

/** 글 속 숫자만 움직인다. `2시간 5분`·`1억 8,319만 원`처럼 단위가 여럿인 글도 숫자끼리 이어진다. */
export function FlowText({ children, arrive = false, roll = 'step', className }: FlowTextProps) {
  const flow = useFlow(children, arrive, roll);
  return (
    <span data-slot='flow-number' data-flow={flow.phase} className={className}>
      {drawn(flow, roll)}
    </span>
  );
}

function drawn(flow: Flow, roll: Roll) {
  switch (flow.phase) {
    case 'still':
      return flow.text;
    case 'arrive':
      return <ArrivingRuns text={flow.text} />;
    default:
      return <Runs flow={flow} onlyPlaces={roll === 'places'} />;
  }
}

/** 자리마다 숫자 띠가 한 바퀴 돌아 제 숫자에 선다. 띠와 겹친 글자는 CSS가 그려 문서의 글자에는 값이 한 번만 남는다. */
function ArrivingRuns({ text }: { readonly text: string }) {
  return flowRuns(text).map((run, index) =>
    run.kind === 'text' ? (
      // oxlint-disable-next-line react/no-array-index-key -- 숫자 사이의 글은 몇 번째인지 말고 이름이 없다.
      <span key={`text/${index}`}>{run.text}</span>
    ) : (
      <span key={run.key} data-slot='flow-run'>
        <span data-slot='flow-under'>{run.text}</span>
        <span aria-hidden data-slot='flow-wheels'>
          {[...run.text].map((char, place) => (
            <span
              // oxlint-disable-next-line react/no-array-index-key -- 자리는 몇 번째인지가 곧 이름이다.
              key={place}
              data-char={char}
              {...(/\d/.test(char) && {
                'data-digit': '',
                style: { '--digit': char } as CSSProperties
              })}
            />
          ))}
        </span>
      </span>
    )
  );
}

/**
 * 굴러가기 시작할 때부터 새 글의 자리에 그린다. 앞 숫자를 옛 글의 자리에 세우면 NumberFlow가 그 자리에서 미끄러져 오며 옆 글자를 덮는다. 앞 글에
 * 없던 숫자는 한 바퀴 돌아 나타난다.
 */
function Runs({
  flow,
  onlyPlaces
}: {
  readonly flow: Exclude<Flow, { phase: 'still' | 'arrive' }>;
  readonly onlyPlaces: boolean;
}) {
  const runs = flowRuns(flow.phase === 'set' ? flow.next : flow.text);
  const from = numbersOf(flow.from);
  return runs.map((run, index) => {
    // oxlint-disable-next-line react/no-array-index-key -- 숫자 사이의 글은 몇 번째인지 말고 이름이 없다.
    if (run.kind === 'text') return <span key={`text/${index}`}>{run.text}</span>;
    const before = from.get(run.key) ?? null;
    if (flow.phase === 'step')
      return <SteppingRun key={run.key} run={run} from={before} onlyPlaces={onlyPlaces} />;
    return (
      <RollingRun
        key={run.key}
        run={run}
        from={before}
        isRolling={flow.phase === 'rolling'}
        isLast={index === runs.length - 1}
      />
    );
  });
}

function numbersOf(text: string): ReadonlyMap<string, NumberRun> {
  return new Map(flowRuns(text).flatMap((run) => (run.kind === 'number' ? [[run.key, run]] : [])));
}

/** 앞 숫자가 밀려 나가고 새 숫자가 들어온다. 커지면 아래에서, 작아지면 위에서 들어온다. 겹치는 두 글은 CSS가 그려 문서의 글자에는 새 값만 남는다. */
function SteppingRun({
  run,
  from,
  onlyPlaces
}: {
  readonly run: NumberRun;
  readonly from: NumberRun | null;
  readonly onlyPlaces: boolean;
}) {
  if (from?.text === run.text) return <span>{run.text}</span>;
  const isDown = from !== null && Number(from.value) > Number(run.value);
  const { head, before, after, tail } = changedPart(from?.text ?? '', run.text, onlyPlaces);
  return (
    <>
      {head}
      <span
        key={run.text}
        data-slot='flow-step'
        data-in={after}
        data-out={before}
        data-trend={isDown ? 'down' : 'up'}
      >
        <span data-slot='flow-place'>{after}</span>
      </span>
      {tail}
    </>
  );
}

/** 밀 글자와 그대로 둘 앞뒤다. 자릿수가 다르면 같은 자리를 견줄 수 없어 통째로 민다. */
function changedPart(before: string, after: string, onlyPlaces: boolean) {
  if (!onlyPlaces || before.length !== after.length) return { head: '', before, after, tail: '' };
  const isChanged = (char: string, place: number) => char !== before[place];
  const start = [...after].findIndex(isChanged);
  const end = [...after].findLastIndex(isChanged) + 1;
  return {
    head: after.slice(0, start),
    before: before.slice(start, end),
    after: after.slice(start, end),
    tail: after.slice(end)
  };
}

/**
 * 글 끝의 숫자는 단위까지 함께 굴려, 자릿수가 바뀌면 단위가 따라 움직인다(`377건`). 뒤에 글이 이어지면 단위는 제자리에 두고 숫자만 오른쪽 끝에 맞춰
 * 굴린다. 단위까지 움직이면 뒤 글자를 덮는다.
 */
function RollingRun({
  run,
  from,
  isRolling,
  isLast
}: {
  readonly run: NumberRun;
  readonly from: NumberRun | null;
  readonly isRolling: boolean;
  readonly isLast: boolean;
}) {
  const isTurn = from === null;
  const { value, format, prefix } = isRolling || from === null ? run : from;
  return (
    <>
      <span data-slot='flow-run'>
        <span data-slot='flow-place'>{isLast ? run.text : run.body}</span>
        <span aria-hidden data-slot='flow-roll' data-edge={isLast ? 'start' : 'end'}>
          <NumberFlow
            // 라이브러리는 받은 값이 앞과 같으면 다시 그리지 않는다. 한 바퀴만 돌 때는 같은 값을 숫자로 한 번, 글자로 한 번 넘겨 다시 그리게 한다.
            value={isTurn && !isRolling ? Number(value) : value}
            locales='ko-KR'
            format={format}
            prefix={prefix}
            suffix={isLast ? run.suffix : ''}
            transformTiming={SPIN}
            spinTiming={SPIN}
            opacityTiming={FADE}
            plugins={isTurn ? WHOLE_TURN : undefined}
            respectMotionPreference={false}
          />
        </span>
      </span>
      {isLast ? null : run.suffix}
    </>
  );
}

interface FlowNumberProps {
  /** 십진 문자열(`'88.641'`)이나 정수. 금액·비율은 계약의 십진 문자열을 그대로 넘겨 Number로 바꾸며 생기는 흔들림을 막는다. */
  readonly value: `${number}` | number;
  readonly kind: FlowNumberKind;
  readonly className?: string;
}

/** 값 하나를 뜻에 맞는 글자로 바꿔 굴린다. 큰 숫자 자간(`tracking-number`)을 쓴다. */
export function FlowNumber({ value, kind, className }: FlowNumberProps) {
  return (
    <FlowText roll='digits' className={cn('tracking-number tabular-nums', className)}>
      {formatFlowNumber(value, kind)}
    </FlowText>
  );
}
