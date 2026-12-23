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
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject
} from 'react';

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

/** 값이 같아도 자리마다 한 바퀴를 돌아 제자리에 선다. 처음 보이는 숫자를 0에서 올리면 맞지 않는 수가 잠깐 보인다. */
const WHOLE_TURN: NonNullable<NumberFlowProps['plugins']> = [
  {
    getDelta: (value: number, previous: number, digit: { readonly length: number }) =>
      value === previous ? digit.length : undefined
  }
];

/** `from`은 앞 글이다. 앞 글이 없으면(`null`) 값은 그대로이고 한 바퀴 돌아 제자리에 선다. */
type Flow =
  | { readonly phase: 'still'; readonly text: string }
  /** 앞 숫자를 NumberFlow에 먼저 세운다. 이 모습은 그려지기 전에 `rolling`으로 넘어간다. */
  | { readonly phase: 'set'; readonly next: string; readonly from: string | null }
  | { readonly phase: 'rolling'; readonly text: string; readonly from: string | null }
  /** 숫자가 통째로 한 칸 밀려 바뀐다. `roll='step'`인 자리와 굴릴 수 없는 브라우저(지원 하한 Chrome 109)다. */
  | { readonly phase: 'step'; readonly text: string; readonly from: string | null };

const subscribeNothing = () => () => undefined;

/** 서버가 그린 글을 이어받는 동안(hydration)에는 거짓이고, 브라우저에서 새로 붙은 자리에서는 첫 그림부터 참이다. */
const useIsHydrated = () =>
  useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false
  );

/**
 * `flow-number.css`의 `flow-fresh`가 아직 도는지 본다. 숫자가 화면에 보이기 시작할 때부터 잠깐만 돌고 아무것도 바꾸지 않는 애니메이션이다. 화면이 긴
 * 일을 하는 동안에는 애니메이션의 시계가 멈춰 있어 한참 보인 숫자도 막 보인 것으로 나오므로, 그동안 실제로 흐른 시간을 더해 견준다.
 */
const isJustShown = (place: Element | null) => {
  const fresh = place
    ?.getAnimations()
    .find((it) => 'animationName' in it && it.animationName === 'flow-fresh');
  if (!fresh) return false;
  const now = performance.now();
  const stalled = now - Number(fresh.timeline?.currentTime ?? now);
  return Number(fresh.currentTime) + stalled < Number(fresh.effect?.getComputedTiming().endTime);
};

function useFlow(
  place: RefObject<HTMLElement | null>,
  text: string,
  arrive: boolean,
  roll: Roll
): Flow {
  const canRoll = useIsSupported() && roll === 'digits';
  const isHydrated = useIsHydrated();
  const moved = (from: string | null): Flow =>
    canRoll ? { phase: 'set', next: text, from } : { phase: 'step', text, from };
  // 새로 붙은 숫자는 첫 그림부터 굴린다. 한 번 그린 뒤에 굴리면 다 보인 값이 잠시 뒤에 다시 돈다.
  const [flow, setFlow] = useState<Flow>(() =>
    arrive && isHydrated ? moved(null) : { phase: 'still', text }
  );
  const [isDue, setDue] = useState(false);
  const arrived = useRef(flow.phase !== 'still');

  const shown = flow.phase === 'set' ? flow.next : flow.text;
  if (isDue) {
    setDue(false);
    if (flow.phase === 'still') setFlow(moved(null));
  } else if (text !== shown) setFlow(moved(shown));

  useLayoutEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- NumberFlow는 이미 문서에 붙은 앞 값이 새 값으로 바뀔 때만 움직인다. 두 번 그리되 그 사이를 화면에 내지 않는다.
    if (flow.phase === 'set') setFlow({ phase: 'rolling', text: flow.next, from: flow.from });
  }, [flow]);

  useEffect(() => {
    if (flow.phase !== 'rolling' && flow.phase !== 'step') return;
    const timer = window.setTimeout(() => setFlow({ phase: 'still', text: flow.text }), SETTLE);
    return () => window.clearTimeout(timer);
  }, [flow]);

  // 서버가 그린 숫자는 이어받은 뒤에 굴린다. 굴릴 수 있는 브라우저인지도 그때 알므로 여기서 바로 정하지 않고 다음 그림에서 정한다. 이어받기가 늦어 이미
  // 읽고 있는 숫자는 굴리지 않는다. 값이 그대로인데 뒤늦게 돌면 숫자가 바뀐 것으로 읽힌다.
  useEffect(() => {
    if (!arrive || arrived.current) return;
    arrived.current = true;
    // oxlint-disable-next-line react/set-state-in-effect -- 화면에 언제 보였는지는 이어받은 뒤에 문서에서만 알 수 있다.
    if (isJustShown(place.current)) setDue(true);
  }, [arrive, place]);

  return flow;
}

/**
 * `step`은 숫자를 통째로 한 칸 밀고, `digits`는 자리마다 굴린다(NumberFlow). 칸과 판의 주인공 숫자만 `digits`다. 자리마다 굴리면 자리 하나가 프레임마다
 * 스타일을 새로 셈하는 요소 열 개라, 막대 위 숫자처럼 수십 개가 한꺼번에 바뀌는 자리까지 굴리면 화면이 끊긴다(#1289).
 */
type Roll = 'digits' | 'step';

interface FlowTextProps {
  /** 다 맞춘 글이다(`number-format`의 표기 함수가 낸 글자나 그 글자가 든 짧은 문장). */
  readonly children: string;
  /** 처음 보일 때 자리마다 한 바퀴 돌아 제자리에 선다. 칸의 주인공 숫자에만 준다. */
  readonly arrive?: boolean;
  readonly roll?: Roll;
  readonly className?: string;
}

/** 글 속 숫자만 움직인다. `2시간 5분`·`1억 8,319만 원`처럼 단위가 여럿인 글도 숫자끼리 이어진다. */
export function FlowText({ children, arrive = false, roll = 'step', className }: FlowTextProps) {
  const place = useRef<HTMLSpanElement>(null);
  const flow = useFlow(place, children, arrive, roll);
  return (
    <span
      ref={place}
      data-slot='flow-number'
      data-flow={flow.phase}
      data-arrive={arrive || undefined}
      className={className}
    >
      {flow.phase === 'still' ? flow.text : <Runs flow={flow} />}
    </span>
  );
}

/**
 * 굴러가기 시작할 때부터 새 글의 자리에 그린다. 앞 숫자를 옛 글의 자리에 세우면 NumberFlow가 그 자리에서 미끄러져 오며 옆 글자를 덮는다. 앞 글에
 * 없던 숫자는 한 바퀴 돌아 나타난다.
 */
function Runs({ flow }: { readonly flow: Exclude<Flow, { phase: 'still' }> }) {
  const runs = flowRuns(flow.phase === 'set' ? flow.next : flow.text);
  const from = flow.from === null ? null : numbersOf(flow.from);
  return runs.map((run, index) => {
    // oxlint-disable-next-line react/no-array-index-key -- 숫자 사이의 글은 몇 번째인지 말고 이름이 없다.
    if (run.kind === 'text') return <span key={`text/${index}`}>{run.text}</span>;
    const before = from?.get(run.key) ?? null;
    if (flow.phase === 'step') return <SteppingRun key={run.key} run={run} from={before} />;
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
function SteppingRun({ run, from }: { readonly run: NumberRun; readonly from: NumberRun | null }) {
  if (from?.text === run.text) return <span>{run.text}</span>;
  const isDown = from !== null && Number(from.value) > Number(run.value);
  return (
    <span
      key={run.text}
      data-slot='flow-step'
      data-in={run.text}
      data-out={from?.text ?? ''}
      data-trend={isDown ? 'down' : 'up'}
    >
      <span data-slot='flow-place'>{run.text}</span>
    </span>
  );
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
