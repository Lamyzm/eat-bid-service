import { afterEach, describe, expect, test } from 'bun:test';
import path from 'node:path';

import { act, cleanup, render } from '@testing-library/react';
import { renderToString } from 'react-dom/server';

import { flowNumberTime } from '@/shared/lib/time-policy';

import { FlowText } from './flow-number';

afterEach(cleanup);

// 서버가 그린 첫 그림은 DOM이 없는 따로 띄운 bun 프로세스에서 본다. 같은 시험 프로세스에서는 앞서 돈 다른 시험(숫자 카드 등)이 happy-dom 위에서
// `@number-flow/react`를 먼저 불러 두면 그 모듈의 브라우저 판정(`esm-env`)이 굳어, 뒤에서 판정을 바꿔도 서버 그림이 빈 채로 나온다 — 시험 차례에
// 따라 붙었다 떨어지는 시험이 된다(PR #1228 CI). 따로 띄운 프로세스는 Next 서버처럼 window가 없어 판정을 흉내 낼 필요도 없다.
const WEB_ROOT = path.resolve(import.meta.dir, '../../..');
const SCRIPT = path.join(import.meta.dir, '__fixtures__', 'flow-number-ssr.tsx');

function serverHtml(): Readonly<Record<'percent' | 'bid' | 'count', string>> {
  const result = Bun.spawnSync([process.execPath, SCRIPT], { cwd: WEB_ROOT });
  if (result.exitCode !== 0) throw new Error(result.stderr.toString());
  return JSON.parse(result.stdout.toString().trim().split('\n').at(-1) ?? '{}');
}

describe('굴러가는 숫자(flow-number)', () => {
  const html = serverHtml();

  test('서버가 그린 첫 그림에 다 된 숫자 글자가 그대로 있다', () => {
    expect(html.percent).toContain('88.642%');
    expect(html.percent).toContain('tabular-nums');
    expect(html.percent).toContain('tracking-number');
  });

  test('eatbid 값은 소수 셋에서 버리고 건수는 쉼표와 단위를 붙인다', () => {
    expect(html.bid).toContain('88.585%');
    expect(html.count).toContain('1,234건');
  });
});

// 시험의 DOM(happy-dom)은 자리마다 굴리는 데 필요한 CSS를 모르므로 여기서는 늘 한 칸 밀기다. 자리마다 굴러가는 모습은 `home-motion.spec.ts`가 본다.
describe('글이 바뀔 때(FlowText)', () => {
  const shown = (container: HTMLElement) => {
    const flow = container.querySelector('[data-slot="flow-number"]');
    return { text: flow?.textContent, phase: flow?.getAttribute('data-flow') };
  };
  const steps = (container: HTMLElement) =>
    [...container.querySelectorAll('[data-slot="flow-step"]')].map((step) =>
      ['data-out', 'data-in', 'data-trend'].map((name) => step.getAttribute(name))
    );
  const settle = () => act(() => Bun.sleep(flowNumberTime.settle + 100));

  test('처음에는 글자 그대로이고, 바뀌면 바뀐 숫자만 밀리며 문서의 글자는 곧바로 새 값이다', async () => {
    const { container, rerender } = render(<FlowText>개찰 394건 중 낙찰 27건</FlowText>);
    expect(shown(container)).toEqual({ text: '개찰 394건 중 낙찰 27건', phase: 'still' });

    rerender(<FlowText>개찰 394건 중 낙찰 31건</FlowText>);
    expect(shown(container)).toEqual({ text: '개찰 394건 중 낙찰 31건', phase: 'step' });
    expect(steps(container)).toEqual([['27건', '31건', 'up']]);

    await settle();
    rerender(<FlowText>개찰 394건 중 낙찰 31건</FlowText>);
    expect(shown(container)).toEqual({ text: '개찰 394건 중 낙찰 31건', phase: 'still' });
    expect(steps(container)).toEqual([]);
  });

  test('작아지면 위에서 들어오고, 앞 글에 없던 숫자는 나가는 숫자 없이 들어온다', () => {
    const { container, rerender } = render(<FlowText>하한 위 7건, 하한미달 3건</FlowText>);
    rerender(<FlowText>낙찰 5건, 하한 위 22건, 하한미달 1건</FlowText>);
    expect(steps(container)).toEqual([
      ['', '5건', 'up'],
      ['7건', '22건', 'up'],
      ['3건', '1건', 'down']
    ]);
  });

  test('새로 붙는 주인공 숫자(arrive)는 첫 그림부터 움직이고, 움직이는 동안에도 글자는 최종 값이다', () => {
    const { container } = render(<FlowText arrive>377건</FlowText>);
    expect(shown(container)).toEqual({ text: '377건', phase: 'step' });
    expect(steps(container)).toEqual([['', '377건', 'up']]);
  });

  test('서버가 먼저 보인 주인공 숫자는 방금 보였을 때만 움직이고, 이미 읽고 있던 숫자는 그대로 둔다', () => {
    /** 처음 보일 때부터 도는 애니메이션이다. `stalled`는 화면이 긴 일을 하느라 애니메이션의 시계가 멈춰 있던 시간이다. */
    const fresh = (stalled: number) => ({
      animationName: 'flow-fresh',
      currentTime: 16,
      timeline: { currentTime: performance.now() - stalled },
      effect: { getComputedTiming: () => ({ endTime: 120 }) }
    });
    const takeOver = (running: readonly object[]) => {
      const container = document.createElement('div');
      container.innerHTML = renderToString(<FlowText arrive>377건</FlowText>);
      const place = container.querySelector('[data-slot="flow-number"]')!;
      Object.assign(place, { getAnimations: () => running });
      document.body.append(container);
      render(<FlowText arrive>377건</FlowText>, { container, hydrate: true });
      return shown(container);
    };
    expect(takeOver([fresh(0)])).toEqual({ text: '377건', phase: 'step' });
    expect(takeOver([fresh(280)])).toEqual({ text: '377건', phase: 'still' });
    expect(takeOver([])).toEqual({ text: '377건', phase: 'still' });
  });

  test('움직이는 도중에 다시 바뀌면 방금 보이던 값에서 마지막 값으로 간다', () => {
    const { container, rerender } = render(<FlowText>1건</FlowText>);
    rerender(<FlowText>2건</FlowText>);
    rerender(<FlowText>9건</FlowText>);
    expect(shown(container)).toEqual({ text: '9건', phase: 'step' });
    expect(steps(container)).toEqual([['2건', '9건', 'up']]);
  });
});
