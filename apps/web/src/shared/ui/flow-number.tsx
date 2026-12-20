/**
 * @module 책임: 값이 바뀔 때 자리마다 굴러가며 바뀌는 숫자를 그리는 유일한 부품이다. `@number-flow/react`는 이 파일만 import하고
 * (`lint:web-boundaries`), 자릿수·소수·단위는 숫자 표기의 주인(`shared/lib/number-format`)이 정한다(ADR 0129 결정 5).
 */
'use client';

import NumberFlow from '@number-flow/react';

import { cn } from '@/shared/lib/cn';
import { flowNumberFormat, type FlowNumberKind } from '@/shared/lib/number-format';

interface FlowNumberProps {
  /** 십진 문자열(`'88.641'`)이나 정수. 금액·비율은 계약의 십진 문자열을 그대로 넘겨 Number로 바꾸며 생기는 흔들림을 막는다. */
  readonly value: `${number}` | number;
  readonly kind: FlowNumberKind;
  readonly className?: string;
}

/**
 * 서버가 그린 첫 그림은 다 된 숫자 글자 그대로다 — 0에서 굴러 올라오지 않아 뼈대 뒤에 숫자 폭이 흔들리지 않는다. 굴러가는 움직임은 값이
 * 바뀔 때만이고, OS 움직임 줄이기 설정을 따르지 않는다(사장님 2026-12-12, #863). 지원 하한 Chrome 109는 움직임에 필요한 CSS가 없어
 * 굴러가지 않고 바뀐 숫자로 바로 바뀐다. 숫자는 고정 폭이고 큰 숫자 자간(`tracking-number`)을 쓴다.
 */
export function FlowNumber({ value, kind, className }: FlowNumberProps) {
  const { locales, format, suffix } = flowNumberFormat(kind);
  return (
    <NumberFlow
      value={value}
      locales={locales}
      format={format}
      suffix={suffix}
      respectMotionPreference={false}
      data-slot='flow-number'
      className={cn('tabular-nums tracking-number', className)}
    />
  );
}
