/**
 * @module 책임: 하루 그림 한 장의 수명 — 장면을 받아 자리를 잡고, 바뀌는 동안 그리고, 다 바뀌면 멈추고, 고른 공고만 다시 얹는다. 점은 한 번 그려 두어 줄을
 * 훑는 동안 다시 그리지 않는다.
 */
import type { Curtain } from '@/app/(workspace)/openings/_utils/curtain';
import type { DaySort } from '@/app/(workspace)/openings/_utils/day-view';
import { gapText } from '@/app/(workspace)/openings/_utils/gap-text';
import { shortSchoolName } from '@/app/(workspace)/openings/_utils/school-name';
import { fitCanvas, type Canvas } from '@/shared/ui/plot/canvas';

import { textWidth, type FontOf } from '@/app/(workspace)/openings/_utils/brush';
import { captionsOf, type Captions } from './captions';
import { changeKind } from './change';
import { curtainOf } from './curtain-of';
import { noticeAt, type Spot } from './hit';
import { isOrdered, type Lane, type LaneGroup } from './lanes';
import { layoutOf, type Layout } from './layout';
import { Motion, STILL, type Change, type Moment } from './motion';
import { paintBoxes, paintLane } from './paint-boxes';
import { paintMarks } from './paint-marks';
import { paintBand, paintTag } from './paint-picked';
import { paintText } from './paint-text';
import { dayColors, type DayColors, type Stage } from './stage';

export interface Scene {
  readonly sort: DaySort;
  readonly groups: readonly LaneGroup[];
}

/** 화면에 붙은 canvas를 잰 값이다. 크기나 밝기가 바뀌면 다시 잰다. */
interface Surface {
  readonly canvas: Canvas;
  readonly unit: number;
  readonly colors: DayColors;
  readonly font: FontOf;
}

const ROOT_REM = 16;
const scaleOf = (sort: DaySort) => (sort === 'floor' ? 0 : 1);

export class DayPicture {
  readonly #element: HTMLCanvasElement;
  /** 상자와 줄 바탕, 표시, 바꾸기 전 화면을 따로 그려 둔다. */
  readonly #layers = { back: newLayer(), marks: newLayer(), before: newLayer() };
  #surface: Surface | null = null;
  #scene: Scene | null = null;
  #layout: Layout | null = null;
  readonly #motion = new Motion();
  #captions: Captions | null = null;
  #picked: number | null = null;
  #frame = 0;

  constructor(element: HTMLCanvasElement) {
    this.#element = element;
  }

  show(scene: Scene): void {
    if (scene === this.#scene) return;
    const before = this.#scene === null ? null : this.#layout;
    this.#scene = scene;
    if (this.#surface === null) return;
    const layout = this.#place(this.#surface, scene);
    if (before !== null && gainsOrder(before, layout)) {
      this.#layout = layout;
      this.#captions = null;
      this.#motion.fanOut();
      this.#request();
      return;
    }
    const kind = changeKind(before?.lanes.length ?? 0, layout.lanes.length);
    if (kind === 'fade') this.#keepBefore();
    const xs = new Map(
      before?.lanes.map((lane, index) => [keyOf(lane), before.centers[index] ?? 0])
    );
    this.#motion.begin({
      kind,
      before,
      from: layout.lanes.map((lane) => xs.get(keyOf(lane)) ?? null)
    });
    this.#layout = layout;
    this.#captions = null;
    this.#request();
  }

  pick(index: number | null): void {
    if (index === this.#picked) return;
    this.#picked = index;
    this.#request();
  }

  /** 자리 크기, 밝기, 글꼴이 바뀌었다. 움직이지 않고 곧바로 다시 그린다. */
  refit(): void {
    const canvas = fitCanvas(this.#element);
    if (canvas === null) return;
    const first = this.#surface === null;
    const unit = canvas.rem / ROOT_REM;
    const family = getComputedStyle(this.#element).fontFamily;
    this.#surface = {
      canvas,
      unit,
      colors: dayColors(canvas.color),
      font: (weight, size) => `${weight} ${size * unit}px ${family}`
    };
    if (this.#scene === null) return;
    this.#layout = this.#place(this.#surface, this.#scene);
    this.#captions = null;
    if (first) this.#motion.begin({ kind: 'appear', before: null, from: [] });
    else this.#motion.stop();
    // canvas의 크기를 바꾸면 비므로 다음 장을 기다리지 않는다. 처음에는 빈 채로 시작한다.
    if (first) this.#request();
    else this.#paint(STILL);
  }

  at(spot: Spot): number | null {
    // 줄이 다른 자리로 옮겨 가는 동안에는 가리킨 줄이 손 밑에서 바뀐다. 처음 나타나는 동안에는 이미 제자리라 바로 고른다.
    if (this.#motion.change?.kind === 'move') return null;
    const stage = this.#stage(STILL);
    return stage === null ? null : noticeAt(stage, this.#picked, spot);
  }

  /** 그 줄에서 다시 보기를 여닫을 자리와 그림이다. 아직 그린 적이 없으면 null이다. */
  curtain(index: number): Curtain | null {
    const stage = this.#stage(STILL);
    const lane = stage?.layout.lanes[index];
    if (stage === null || lane === undefined) return null;
    this.#captions ??= this.#prepare(stage);
    return curtainOf(stage, lane, stage.xOf(index), {
      layers: [this.#layers.back, this.#layers.marks],
      whole: this.#element
    });
  }

  stop(): void {
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.#motion.stop();
  }

  #place({ canvas, unit, font }: Surface, { sort, groups }: Scene): Layout {
    return layoutOf({
      width: canvas.width,
      height: canvas.height,
      unit,
      sort,
      groups,
      nameOf: (lane, nearest) => {
        const school = shortSchoolName(lane.item.notice.school);
        const gap = nearest ? gapTextOf(lane) : null;
        const text = gap === null ? school : `${school} ${gap}`;
        return { text, width: textWidth(canvas.context, text, font(700, 13)) };
      }
    });
  }

  #request(): void {
    if (this.#frame === 0 && this.#surface !== null)
      this.#frame = requestAnimationFrame((now) => this.#tick(now));
  }

  #tick(now: number): void {
    this.#frame = 0;
    this.#paint(this.#motion.advance(now, this.#layout?.lanes.length ?? 0));
    if (this.#motion.running) this.#request();
  }

  #stage({ progress: { position }, spreadMix }: Moment): Stage | null {
    const layout = this.#layout;
    const surface = this.#surface;
    if (surface === null || layout === null) return null;
    const change = this.#motion.change?.kind === 'move' ? this.#motion.change : null;
    const { sort, plotBottom, centers } = layout;
    const between = (from: number | null | undefined, to: number) =>
      from == null ? to : from + (to - from) * position;
    const before = change?.before;
    return {
      context: surface.canvas.context,
      layout,
      colors: surface.colors,
      font: surface.font,
      scaleMix: between(before == null ? null : scaleOf(before.sort), scaleOf(sort)),
      plotBottom: between(before?.plotBottom, plotBottom),
      spreadMix,
      xOf: (index) => between(change?.from[index], centers[index] ?? 0)
    };
  }

  #paint(moment: Moment): void {
    const { progress, spreadMix } = moment;
    const stage = this.#stage(moment);
    const surface = this.#surface;
    if (stage === null || surface === null) return;
    const { width, height } = surface.canvas;
    this.#element.toggleAttribute('data-moving', !progress.done || spreadMix < 1);
    stage.context.clearRect(0, 0, width, height);
    const { change } = this.#motion;
    if (change === null || change.kind === 'fade') this.#paintSettled(stage, progress);
    else this.#paintMoving(stage, progress, change);
    // 점이 펴지는 동안에는 그려 둔 표시를 다시 쓰지 않는다.
    if (spreadMix < 1) this.#captions = null;
  }

  #paintMoving(stage: Stage, progress: Moment['progress'], change: Change): void {
    const { layout } = stage;
    const { position, text } = progress;
    if (change.before !== null) paintBoxes({ ...stage, layout: change.before }, 1 - position);
    // 불러오는 동안의 빈 상자가 이미 서 있으면 상자를 다시 나타내지 않는다.
    paintBoxes(stage, change.kind === 'appear' && change.before !== null ? 1 : progress.boxes);
    paintMarks(stage, {
      // 앞 그림에 없던 공고는 절반쯤 옮겨 간 뒤에 나온다.
      appearance: (index) =>
        change.kind === 'move' && change.from[index] == null && position < 0.5
          ? 0
          : progress.appearance(index)
    });
    if (text > 0) paintText(stage, captionsOf(stage), text, nearestGap(layout));
    if (this.#picked !== null) paintTag(stage, this.#picked, text);
    this.#captions = null;
  }

  #paintSettled(stage: Stage, { position, done }: Moment['progress']): void {
    const { context } = stage;
    this.#captions ??= this.#prepare(stage);
    this.#put(context, this.#layers.back);
    if (this.#picked !== null) paintBand(stage, this.#picked, 1);
    this.#put(context, this.#layers.marks);
    paintText(stage, this.#captions, 1, nearestGap(stage.layout));
    if (this.#picked !== null) paintTag(stage, this.#picked, 1);
    if (done) return;
    context.globalAlpha = 1 - position;
    this.#put(context, this.#layers.before);
    context.globalAlpha = 1;
  }

  /** 상자·줄 바탕과 표시를 따로 그려 둔다. 그 사이에 고른 줄의 띠가 들어간다. */
  #prepare(stage: Stage): Captions {
    const back = this.#clear(this.#layers.back);
    const marks = this.#clear(this.#layers.marks);
    if (back !== null) {
      const behind = { ...stage, context: back };
      paintBoxes(behind, 1);
      stage.layout.lanes.forEach((_, index) => paintLane(behind, stage.xOf(index), 1));
    }
    if (marks !== null) paintMarks({ ...stage, context: marks }, { lanes: false });
    return captionsOf(stage);
  }

  #keepBefore(): void {
    const { width, height } = this.#element;
    const context = this.#clear(this.#layers.before);
    if (context === null) return;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.drawImage(this.#element, 0, 0, width, height);
  }

  #clear(layer: HTMLCanvasElement): CanvasRenderingContext2D | null {
    const context = layer.getContext('2d');
    if (context === null || this.#surface === null) return null;
    layer.width = this.#element.width;
    layer.height = this.#element.height;
    const ratio = this.#element.width / this.#surface.canvas.width;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    return context;
  }

  #put(context: CanvasRenderingContext2D, layer: HTMLCanvasElement): void {
    if (this.#surface === null) return;
    const { width, height } = this.#surface.canvas;
    context.drawImage(layer, 0, 0, width, height);
  }
}

const newLayer = () => document.createElement('canvas');
const keyOf = (lane: Lane) => lane.item.notice.auctionId;

/** 같은 공고가 같은 차례로 있고, 넣은 순서만 새로 알게 됐다. */
function gainsOrder(before: Layout, after: Layout): boolean {
  return (
    before.sort === after.sort &&
    before.lanes.length === after.lanes.length &&
    before.lanes.every((lane, index) => {
      const next = after.lanes[index];
      return next !== undefined && keyOf(lane) === keyOf(next) && !isOrdered(lane);
    }) &&
    after.lanes.some(isOrdered)
  );
}

function gapTextOf({ item }: Lane): string | null {
  const top = item.mine?.top ?? null;
  return top === null ? null : gapText(top, item.notice.award.rate);
}

const nearestGap = ({ nearest }: Layout) => (nearest === null ? null : gapTextOf(nearest));
