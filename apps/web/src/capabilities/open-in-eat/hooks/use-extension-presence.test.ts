import { afterEach, describe, expect, test } from 'bun:test';

import { installExtension, noExtension, READY, restoreChrome } from '../__fixtures__/fake-chrome';
import { lookForExtension, seenExtension, watchExtension } from './use-extension-presence';

const leave: (() => void)[] = [];
const watch = (listener: () => void = () => undefined) => {
  const stop = watchExtension(listener);
  leave.push(stop);
  return stop;
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(() => {
  for (const stop of leave.splice(0)) stop();
  restoreChrome();
});

describe('이 브라우저에 확장이 있는지 기억하는 곳(#1438)', () => {
  test('단추가 여럿이어도 한 번만 묻고 모두에게 같은 답을 준다', async () => {
    noExtension();
    await lookForExtension();
    const { heard } = installExtension(() => READY);
    const told: string[] = [];
    watch(() => told.push('첫째'));
    watch(() => told.push('둘째'));
    await settle();
    expect(heard).toHaveLength(1);
    expect(told).toEqual(['첫째', '둘째']);
    expect(seenExtension()).toBe('ready');
  });

  test('창으로 돌아오면 다시 물어 그 사이 추가한 확장을 알아챈다', async () => {
    noExtension();
    watch();
    await settle();
    expect(seenExtension()).toBe('none');
    installExtension(() => READY);
    window.dispatchEvent(new Event('focus'));
    await settle();
    expect(seenExtension()).toBe('ready');
  });

  test('탭으로 돌아와도 다시 묻고, 보는 단추가 없으면 묻지 않는다', async () => {
    noExtension();
    const stop = watch();
    await settle();
    const { heard } = installExtension(() => READY);
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(heard).toHaveLength(1);
    stop();
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(heard).toHaveLength(1);
  });

  test('먼저 물은 답이 늦게 와도 새 답을 덮지 않는다', async () => {
    let answerFirst: (reply: unknown) => void = () => undefined;
    installExtension(() => new Promise((resolve) => (answerFirst = resolve)));
    const first = lookForExtension();
    installExtension(() => READY);
    await lookForExtension();
    answerFirst(undefined);
    await first;
    expect(seenExtension()).toBe('ready');
  });
});
