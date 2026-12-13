/**
 * @module 책임: 화면의 답 숫자(32, 화면에 하나)와 둘째 큰 숫자(24)를 단위와 함께 그리고, 숫자를 낼 수 없으면 `–`와 까닭 한 줄로 그린다.
 */
import { cn } from '@/shared/lib/cn';

/**
 * 답 숫자 표시 모델이다. 숫자는 이미 꼴을 맞춘 글(`90.111`)로 받는다 — 표기의 주인은 `number-format` 하나다.
 * 표본이 모자라거나 흔들림이 커서 숫자를 비울 때는 `empty`이고, 그 칸이 한 문장으로 까닭을 말한다(05-fixes 바닥 규칙).
 */
export type AnswerNumberView =
  | {
      readonly kind: 'value';
      readonly number: string;
      readonly unit: string;
      /**
       * 숫자 뜻 색: eatbid 값은 파랑, 하한미달은 빨강, 그 밖은 검정. 초록은 없다. 색만으로 뜻을 말하지 않으므로 `under`를 쓰는 화면은
       * `하한미달` 글을 숫자 곁(라벨·표지)에 함께 둔다.
       */
      readonly tone?: 'plain' | 'eatbid' | 'under';
    }
  | { readonly kind: 'empty'; readonly reason: string };

const TONE = {
  plain: 'text-ink-1',
  eatbid: 'text-brand-strong',
  under: 'text-danger'
} as const;

// `answer`(32)는 화면에 하나뿐이다 — e2e `expectOneAnswerNumber`가 화면마다 센다. 값 칸처럼 여럿이 서는 자리는 `second`(24)를 쓴다.
const SIZE = {
  answer: { number: 'text-value', unit: 'text-heading' },
  second: { number: 'text-title', unit: 'text-label' }
} as const;

export function AnswerNumber({
  value,
  size = 'answer',
  className
}: {
  readonly value: AnswerNumberView;
  readonly size?: keyof typeof SIZE;
  readonly className?: string;
}) {
  if (value.kind === 'empty') {
    return (
      <div data-slot='answer-number' className={cn('flex flex-col gap-1', className)}>
        <span className={cn('font-bold text-ink-1', SIZE[size].number)}>–</span>
        <span className='text-table text-ink-3'>{value.reason}</span>
      </div>
    );
  }
  return (
    <div
      data-slot='answer-number'
      className={cn(
        'flex items-baseline gap-0.5 font-bold tracking-tight tabular-nums',
        TONE[value.tone ?? 'plain'],
        className
      )}
    >
      <span className={SIZE[size].number}>{value.number}</span>
      <span className={cn('font-semibold', SIZE[size].unit)}>{value.unit}</span>
    </div>
  );
}
