import { afterEach, describe, expect, test } from 'bun:test';

import { act, cleanup, render } from '@testing-library/react';
import { useLayoutEffect, useState } from 'react';

import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import type { PastLine } from '../utils/past-lines';
import { useDrawnPicture } from './use-drawn-picture';

afterEach(cleanup);

const roundsOf = (...ids: string[]) =>
  ids.map((auctionId) => ({ auctionId })) as unknown as readonly Round[];
const line = (key: string, on: boolean) => ({ key, on }) as unknown as PastLine;

const FIRST = {
  rounds: roundsOf('1', '2', '3'),
  lines: [line('mine', true), line('floor', true)],
  compare: false,
  offset: false,
  joined: true,
  items: false,
  uncounted: false,
  nameOf: () => '업체',
  picked: null as string | null
};

const onOf = (lines: readonly PastLine[]) =>
  lines.map(({ key, on }) => `${key} ${on ? '켜짐' : '꺼짐'}`).join(', ');

/** 화면에 선 차례대로 그림과 이름이 어떤 상태였는지 적는다. */
function follow(next: Partial<typeof FIRST>) {
  const seen: { rounds: number; active: number; drawn: string; names: string }[] = [];
  let change!: (value: typeof FIRST) => void;
  function Probe() {
    const [{ picked, ...drawing }, set] = useState(FIRST);
    const { picture, names } = useDrawnPicture(drawing, { hovered: null, picked });
    useLayoutEffect(() => {
      change = set;
      seen.push({
        rounds: picture.rounds.length,
        active: picture.active,
        drawn: onOf(picture.lines),
        names: onOf(names)
      });
    }, [picture, names]);
    return null;
  }
  render(<Probe />);
  seen.length = 0;
  act(() => change({ ...FIRST, ...next }));
  return seen;
}

describe('늦게 그리는 지난 낙찰의 그림', () => {
  test('줄을 끄면 이름이 먼저 꺼지고 그림이 뒤따른다', () => {
    const seen = follow({ lines: [line('mine', false), line('floor', true)] });
    expect(seen.map(({ names }) => names)).toEqual([
      'mine 꺼짐, floor 켜짐',
      'mine 꺼짐, floor 켜짐'
    ]);
    expect(seen.map(({ drawn }) => drawn)).toEqual([
      'mine 켜짐, floor 켜짐',
      'mine 꺼짐, floor 켜짐'
    ]);
  });

  test('줄이 늘면 이름은 표와 함께 늘어 줄이 어긋나지 않는다', () => {
    const seen = follow({ lines: [...FIRST.lines, line('added-9', true)] });
    expect(seen.map(({ names }) => names.split(', ').length)).toEqual([2, 3]);
    expect(seen.map(({ drawn }) => drawn.split(', ').length)).toEqual([2, 3]);
  });

  test('고른 공고는 늦추지 않는다', () => {
    expect(follow({ picked: '1' })[0]?.active).toBe(0);
  });

  test('공고가 줄어드는 동안에도 고른 자리는 그려진 공고 안에 있다', () => {
    for (const { rounds, active } of follow({ rounds: roundsOf('3') }))
      expect(active).toBe(rounds - 1);
  });
});
