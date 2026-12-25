/** @module 책임: 다시 보기의 한순간을 뒤에 있는 것부터 차례로 그린다. 무대의 바탕과 여닫는 모양은 부르는 쪽이 먼저 칠한다. */
import type { Frame } from './frame';
import { paintAxis } from './paint-axis';
import { paintBids } from './paint-bids';
import { paintDraw } from './paint-draw';
import { paintFloor } from './paint-floor';
import { paintEnds, paintHeadline } from './paint-headline';
import { paintLabels } from './paint-labels';
import { paintNear } from './paint-near';
import { paintPlanned } from './paint-planned';
import type { Scenes } from './scenes';
import { shownLabels } from './shown-labels';

export function paintReplay(frame: Frame, scenes: Scenes): void {
  const { context, replay } = frame;
  const labels = shownLabels(frame, scenes);
  paintAxis(frame);
  if (replay.draw !== null) paintDraw(frame, replay.draw);
  paintPlanned(frame);
  paintFloor(frame);
  paintBids(frame, labels);
  paintLabels(frame, labels);
  if (scenes.near !== null) paintNear(frame, scenes.near);
  paintHeadline(frame);
  paintEnds(frame);
  context.globalAlpha = 1;
}
