import { expect, test } from 'bun:test';

import { startThemeTransition } from './theme-transition';

function withTransition(value: unknown, run: () => void) {
  const matchMediaDescriptor = Object.getOwnPropertyDescriptor(window, 'matchMedia');
  const transitionDescriptor = Object.getOwnPropertyDescriptor(document, 'startViewTransition');
  // OS가 움직임 줄이기를 켰다고 답해도 결과가 같아야 한다(#863).
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: () => ({ matches: true })
  });
  if (value === undefined) Reflect.deleteProperty(document, 'startViewTransition');
  else Object.defineProperty(document, 'startViewTransition', { configurable: true, value });
  try {
    run();
  } finally {
    if (matchMediaDescriptor) Object.defineProperty(window, 'matchMedia', matchMediaDescriptor);
    else Reflect.deleteProperty(window, 'matchMedia');
    if (transitionDescriptor)
      Object.defineProperty(document, 'startViewTransition', transitionDescriptor);
    else Reflect.deleteProperty(document, 'startViewTransition');
  }
}

test('움직임 줄이기 설정과 상관없이 View Transition으로 테마를 바꾼다', () => {
  const events: string[] = [];
  withTransition(
    (apply: () => void) => {
      events.push('transition');
      apply();
    },
    () => {
      startThemeTransition(() => events.push('apply'));
    }
  );
  expect(events).toEqual(['transition', 'apply']);
});

test('View Transition이 없는 브라우저에서는 즉시 테마를 적용한다', () => {
  const events: string[] = [];
  withTransition(undefined, () => {
    startThemeTransition(() => events.push('apply'));
  });
  expect(events).toEqual(['apply']);
});
