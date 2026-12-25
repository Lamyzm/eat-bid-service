/**
 * @module 책임: 하루 그림 한 장의 수명 — 장면을 받아 자리를 잡고, 바뀌는 동안 그리고, 다 바뀌면 멈추고, 고른 공고만 다시 얹는다. 점은 한 번 그려 두어 줄을
 * 훑는 동안 다시 그리지 않는다.
 */
import type { DaySort } from '@/app/(workspace)/openings/_utils/day-view';
import { gapText } from '@/app/(workspace)/openings/_utils/gap-text';
import { shortSchoolName } from '@/app/(workspace)/openings/_utils/school-name';
import { fitCanvas, type Canvas } from '@/shared/ui/plot/canvas';

import { textWidth } from './brush';
import { captionsOf, type Captions } from './captions';
import { changeKind, progressOf, SETTLED, type ChangeKind, type Progress } from './change';
import { noticeAt, type Spot } from './hit';
import type { Lane, LaneGroup } from './lanes';
import { layoutOf, type Layout } from './layout';
import { paintBoxes, paintLane } from './paint-boxes';
import { paintMarks } from './paint-marks';
import { paintBand, paintTag } from './paint-picked';
import { paintText } from './paint-text';
import { dayColors, type DayColors, type FontOf, type Stage } from './stage';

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

interface Change {
  readonly kind: ChangeKind;
  readonly before: Layout | null;
  /** 줄마다 떠나온 자리다. 앞 그림에 없던 공고는 null이다. */
  readonly from: readonly (number | null)[];
  /** 첫 장을 그린 때다. 준비가 길어도 움직임을 잘라먹지 않는다. */
  started: number | null;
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
  #change: Change | null = null;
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
    const kind = changeKind(before?.lanes.length ?? 0, layout.lanes.length);
    if (kind === 'fade') this.#keepBefore();
    const xs = new Map(
      before?.lanes.map((lane, index) => [keyOf(lane), before.centers[index] ?? 0])
    );
    this.#change = {
      kind,
      before,
      from: layout.lanes.map((lane) => xs.get(keyOf(lane)) ?? null),
      started: null
    };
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
    this.#change = first ? { kind: 'appear', before: null, from: [], started: null } : null;
    // canvas의 크기를 바꾸면 비므로 다음 장을 기다리지 않는다. 처음에는 빈 채로 시작한다.
    if (first) this.#request();
    else this.#paint(SETTLED);
  }

  at(spot: Spot): number | null {
    const stage = this.#stage(SETTLED);
    return stage === null || this.#change !== null ? null : noticeAt(stage, this.#picked, spot);
  }

  stop(): void {
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.#change = null;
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
        const gap = nearest ? gapOf(lane) : null;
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
    const change = this.#change;
    if (change === null) return this.#paint(SETTLED);
    const progress = progressOf(
      change.kind,
      change.started === null ? 0 : now - change.started,
      this.#layout?.lanes.length ?? 0
    );
    if (progress.done) this.#change = null;
    this.#paint(progress);
    // 많은 날의 첫 장은 준비에 오래 걸려, 다 그린 다음 장부터 시간을 센다.
    if (change.started === null) requestAnimationFrame((next) => (change.started = next));
    if (!progress.done) this.#request();
  }

  #stage({ position }: Progress, layout = this.#layout): Stage | null {
    const surface = this.#surface;
    if (surface === null || layout === null || this.#layout === null) return null;
    const change = this.#change?.kind === 'move' ? this.#change : null;
    const { sort, plotBottom, centers } = this.#layout;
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
      xOf: (index) => between(change?.from[index], centers[index] ?? 0)
    };
  }

  #paint(progress: Progress): void {
    const stage = this.#stage(progress);
    const surface = this.#surface;
    if (stage === null || surface === null) return;
    const { width, height } = surface.canvas;
    this.#element.toggleAttribute('data-moving', !progress.done);
    stage.context.clearRect(0, 0, width, height);
    const change = this.#change;
    if (change === null || change.kind === 'fade') this.#paintSettled(stage, progress);
    else this.#paintMoving(stage, progress, change);
  }

  #paintMoving(stage: Stage, progress: Progress, change: Change): void {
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

  #paintSettled(stage: Stage, { position, done }: Progress): void {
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

function gapOf({ item }: Lane): string | null {
  const top = item.mine?.top ?? null;
  return top === null ? null : gapText(top, item.notice.award.rate);
}

const nearestGap = ({ nearest }: Layout) => (nearest === null ? null : gapOf(nearest));
