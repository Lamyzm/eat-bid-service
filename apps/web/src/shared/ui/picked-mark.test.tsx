import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { cleanup, render } from '@testing-library/react';
import { StrictMode } from 'react';

import { PickedMark, useMarkTrail } from './picked-mark';

const TOP = { 가: 0, 나: 40, 다: 80 } as const;
type Name = keyof typeof TOP;

const moves: string[] = [];
const sliding = new Map<Element, number>();
const original = {
  animate: Element.prototype.animate,
  box: Element.prototype.getBoundingClientRect
};

beforeEach(() => {
  moves.length = 0;
  sliding.clear();
  // 움직임이 막 시작했을 때의 자리를 돌려준다. 걸린 움직임이 있으면 상자는 아직 떠나온 자리에 있다.
  Element.prototype.animate = function animate(frames) {
    const { translate } = frames as unknown as { translate: string[] };
    moves.push(translate.join(' → '));
    sliding.set(this, Number.parseFloat(translate[0]?.split(' ')[1] ?? '0'));
    return { cancel: () => void sliding.delete(this) } as unknown as Animation;
  };
  Element.prototype.getBoundingClientRect = function box() {
    const name = (this.closest('[data-name]') as HTMLElement | null)?.dataset.name as Name;
    return new DOMRect(0, TOP[name] + (sliding.get(this) ?? 0), 100, 40);
  };
});
afterEach(() => {
  cleanup();
  Element.prototype.animate = original.animate;
  Element.prototype.getBoundingClientRect = original.box;
});

function Group({ picked }: { readonly picked: Name | null }) {
  const trail = useMarkTrail();
  return (Object.keys(TOP) as Name[]).map((name) => (
    <div key={name} data-name={name}>
      {name === picked ? <PickedMark trail={trail} className='' /> : null}
    </div>
  ));
}

describe('고른 표시(picked-mark)', () => {
  test('처음 고른 것은 제자리에 서고, 다른 것을 고르면 앞자리에서 옮겨 온다', () => {
    const { rerender } = render(<Group picked='다' />);
    expect(moves).toEqual([]);
    rerender(<Group picked='가' />);
    expect(moves).toEqual(['0px 80px → 0 0']);
    // 다 옮겨 제자리에 섰다.
    sliding.clear();
    rerender(<Group picked='나' />);
    expect(moves.at(-1)).toBe('0px -40px → 0 0');
  });

  test('효과가 두 번 도는 개발 모드에서도 앞자리에서 옮겨 온다', () => {
    const { rerender } = render(<Group picked='다' />, { wrapper: StrictMode });
    rerender(<Group picked='가' />);
    expect(moves.at(-1)).toBe('0px 80px → 0 0');
  });

  test('고른 것이 한동안 없다가 다시 서면 옛 자리에서 미끄러지지 않는다', async () => {
    const { rerender } = render(<Group picked='다' />);
    rerender(<Group picked={null} />);
    await Promise.resolve();
    rerender(<Group picked='가' />);
    expect(moves).toEqual([]);
  });
});
