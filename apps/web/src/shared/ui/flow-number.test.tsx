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

  test('바뀐 자리만 미는 숫자(places)는 초의 끝자리만 밀고, 자릿수가 바뀌면 통째로 민다', () => {
    const { container, rerender } = render(<FlowText roll='places'>10분 01초</FlowText>);
    rerender(<FlowText roll='places'>10분 00초</FlowText>);
    expect(shown(container)).toEqual({ text: '10분 00초', phase: 'step' });
    expect(steps(container)).toEqual([['1', '0', 'down']]);
    rerender(<FlowText roll='places'>9분 59초</FlowText>);
    expect(shown(container)).toEqual({ text: '9분 59초', phase: 'step' });
    expect(steps(container)).toEqual([
      ['10분', '9분', 'down'],
      ['00', '59', 'up']
    ]);
  });

  test('처음 보이는 주인공 숫자(arrive)는 서버가 그린 글에 자리마다 도는 띠를 이미 담고, 글자는 값 하나뿐이다', () => {
    const container = document.createElement('div');
    container.innerHTML = renderToString(<FlowText arrive>1,204건 중 9건</FlowText>);
    expect(shown(container)).toEqual({ text: '1,204건 중 9건', phase: 'arrive' });
    const digits = [...container.querySelectorAll<HTMLElement>('[data-digit]')];
    expect(digits.map((digit) => digit.style.getPropertyValue('--digit')).join('')).toBe('12049');
  });

  test('다 구른 뒤와 자격을 잃은 뒤에는 보통 글자만 남아, 숨었다 다시 보여도 돌 것이 없다', async () => {
    const rolled = render(<FlowText arrive>377건</FlowText>);
    await settle();
    expect(shown(rolled.container)).toEqual({ text: '377건', phase: 'still' });

    const left = render(<FlowText arrive>377건</FlowText>);
    left.rerender(<FlowText>377건</FlowText>);
    expect(shown(left.container)).toEqual({ text: '377건', phase: 'still' });
  });

  test('움직이는 도중에 다시 바뀌면 방금 보이던 값에서 마지막 값으로 간다', () => {
    const { container, rerender } = render(<FlowText>1건</FlowText>);
    rerender(<FlowText>2건</FlowText>);
    rerender(<FlowText>9건</FlowText>);
    expect(shown(container)).toEqual({ text: '9건', phase: 'step' });
    expect(steps(container)).toEqual([['2건', '9건', 'up']]);
  });
});
