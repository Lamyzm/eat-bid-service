import { expect, test } from 'bun:test';

import { rosterOf } from '@/app/(workspace)/openings/__fixtures__/auction-roster';
import { REPLAY_NOTICE } from '@/app/(workspace)/openings/__fixtures__/replay-notice';
import { geometryOf, isWideStage } from './geometry';
import { replayOf } from './replay-model';

const css = await Bun.file(new URL('../components/replay-stage.css', import.meta.url)).text();
const REM = 16;
/** 그림의 오른쪽 끝과 명단 사이다. */
const GAP = 24;
const pixels = (pattern: RegExp) => Number(pattern.exec(css)?.[1]) * REM;

test('명단의 너비와 넓어지는 폭이 CSS와 그림 계산에서 같다', () => {
  const inset = pixels(/'replay-side'\] \{[^}]*inset: ([\d.]+)rem/u);
  const narrow = pixels(/'replay-side'\] \{[^}]*[^-]width: ([\d.]+)rem/u);
  const turn = pixels(/@container \(width > ([\d.]+)rem\)/u);
  const wide = pixels(/@container \(width > [\d.]+rem\) \{[^}]*[^-]width: ([\d.]+)rem/u);
  const replay = replayOf({
    notice: REPLAY_NOTICE,
    roster: rosterOf([{ name: '해들푸드', won: 9_050_000, awarded: true }]),
    mine: null,
    businessOf: new Map()
  })!;
  const besidePlot = (width: number) => {
    const { plot } = geometryOf(replay, { width, height: 560, unit: 1 });
    return width - plot.x - plot.width;
  };
  expect([isWideStage(turn, 1), isWideStage(turn + 1, 1)]).toEqual([false, true]);
  expect([besidePlot(turn), besidePlot(turn + 1)]).toEqual([
    narrow + inset + GAP,
    wide + inset + GAP
  ]);
});
