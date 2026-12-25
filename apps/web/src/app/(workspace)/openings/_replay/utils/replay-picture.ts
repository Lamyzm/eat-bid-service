/**
 * @module 책임: 다시 보기 그림 한 장의 수명 — 무대의 크기를 재고, 여닫는 동안 줄과 무대 사이를 넓히고, 재생하는 동안 장마다 그리고, 멈추면 쉰다. 단계와
 * 시각은 `Player`가, 무엇을 어디에 칠하는지는 `paint-replay`가 안다.
 */
import { roundBox, type FontOf } from '@/app/(workspace)/openings/_utils/brush';
import type { Curtain } from '@/app/(workspace)/openings/_utils/curtain';
import { between, easeInOut, share } from '@/app/(workspace)/openings/_utils/easing';
import { fitCanvas, type Canvas } from '@/shared/ui/plot/canvas';

import { frameOf, replayColors, type Opening, type ReplayColors } from './frame';
import { geometryOf, type Geometry } from './geometry';
import { paintReplay } from './paint-replay';
import type { Player } from './player';
import type { Replay } from './replay-model';
import { scenesOf, type Scenes } from './scenes';
import { shotAt } from './shot';

/** 그릴 공고 하나와 그 재생이다. */
export interface Film {
  readonly replay: Replay;
  readonly player: Player;
}

interface Surface {
  readonly canvas: Canvas;
  readonly unit: number;
  readonly colors: ReplayColors;
  readonly font: FontOf;
}

/** 줄과 무대 사이를 옮겨 가는 중이다. */
interface Door {
  readonly curtain: Curtain;
  readonly from: number;
  readonly to: 0 | 1;
  readonly lasts: number;
  readonly onEnd: (() => void) | null;
  passed: number;
}

const ROOT_REM = 16;
const OPEN = 800;
const CLOSE = { lasts: 560, least: 60 };
const APPEAR = 220;
/** 첫 장과, 오래 걸린 장이 한 번에 나아갈 수 있는 시간이다. 멈칫한 만큼 건너뛰지 않는다. */
const STEP = { first: 16, most: 50 };
const CORNER = 24;

export class ReplayPicture {
  readonly #element: HTMLCanvasElement;
  #surface: Surface | null = null;
  #film: Film | null = null;
  #placed: { readonly geometry: Geometry; readonly scenes: Scenes } | null = null;
  #pickedId: string | null = null;
  #door: Door | null = null;
  /** 무대가 열린 정도다. */
  #mix = 1;
  /** 글과 점이 나온 시간이다. 명단이 열기 전에 와 있으면 줄의 점이 옮겨 오므로 따로 나타나지 않는다. */
  #appeared = 0;
  #frame = 0;
  #last: number | null = null;
  #leave: (() => void) | null = null;

  constructor(element: HTMLCanvasElement) {
    this.#element = element;
  }

  /** 명단이 오기 전에는 null이고 어두운 무대만 보인다. */
  show(film: Film | null): void {
    if (film === this.#film) return;
    this.#leave?.();
    // 사업장을 바꿔 이름만 달라졌으면 보던 장면에서 바로 바뀐다.
    if (film?.player !== this.#film?.player) this.#appeared = 0;
    this.#film = film;
    this.#placed = null;
    this.#leave = film === null ? null : film.player.subscribe(() => this.#request());
    this.#request();
  }

  /** @param curtain 넓어지기 시작하는 자리다. null이면 무대가 바로 서고 글과 점만 나타난다. */
  open(curtain: Curtain | null): void {
    this.#mix = curtain === null ? 1 : 0;
    this.#door =
      curtain === null ? null : { curtain, from: 0, to: 1, lasts: OPEN, onEnd: null, passed: 0 };
    if (curtain !== null && this.#film !== null) this.#appeared = APPEAR;
    this.#request();
  }

  close(curtain: Curtain | null, onEnd: () => void): void {
    if (curtain === null || this.#surface === null) {
      onEnd();
      return;
    }
    const lasts = Math.max(CLOSE.least, CLOSE.lasts * this.#mix);
    this.#door = { curtain, from: this.#mix, to: 0, lasts, onEnd, passed: 0 };
    this.#request();
  }

  pick(id: string | null): void {
    if (id === this.#pickedId) return;
    this.#pickedId = id;
    this.#request();
  }

  /** 새 글자의 글꼴이 왔다. 글자 폭이 달라져 이름표의 자리만 다시 잡고, 여닫던 움직임은 잇는다. */
  refont(): void {
    this.#placed = null;
    this.#request();
  }

  /** 자리 크기나 밝기가 바뀌었다. 여닫는 중이었으면 그 끝으로 간다. */
  refit(): void {
    const canvas = fitCanvas(this.#element);
    if (canvas === null) return;
    const first = this.#surface === null;
    const unit = canvas.rem / ROOT_REM;
    const family = getComputedStyle(this.#element).fontFamily;
    this.#surface = {
      canvas,
      unit,
      colors: replayColors(canvas.color),
      font: (weight, size) => `${weight} ${size * unit}px ${family}`
    };
    this.#placed = null;
    if (!first) this.#endDoor();
    // canvas의 크기를 바꾸면 비므로 다음 장을 기다리지 않는다.
    this.#paint();
    this.#request();
  }

  /** 화면이 숨는다. 여닫던 것은 그대로 두고, 다시 보이면 `refit`이 그 끝으로 옮긴다. */
  stop(): void {
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.#last = null;
  }

  #endDoor(): void {
    const door = this.#door;
    if (door === null) return;
    this.#door = null;
    this.#mix = door.to;
    door.onEnd?.();
  }

  #request(): void {
    if (this.#frame === 0 && this.#surface !== null)
      this.#frame = requestAnimationFrame((now) => this.#tick(now));
  }

  #tick(now: number): void {
    this.#frame = 0;
    const passed = this.#last === null ? STEP.first : Math.min(STEP.most, now - this.#last);
    this.#last = now;
    this.#advance(passed);
    this.#paint();
    const moving = this.#isMoving();
    this.#element.toggleAttribute('data-moving', moving);
    if (moving) this.#request();
    else this.#last = null;
  }

  #isMoving(): boolean {
    if (this.#door !== null) return true;
    const film = this.#film;
    return film !== null && (this.#appeared < APPEAR || film.player.moving);
  }

  #advance(passed: number): void {
    const door = this.#door;
    if (door !== null) {
      door.passed += passed;
      this.#mix = between(door.from, door.to, share(door.passed / door.lasts));
      if (door.passed >= door.lasts) this.#endDoor();
      return;
    }
    if (this.#film === null) return;
    this.#appeared = Math.min(APPEAR, this.#appeared + passed);
    this.#film.player.advance(passed);
  }

  #paint(): void {
    const surface = this.#surface;
    if (surface === null) return;
    const { context, width, height } = surface.canvas;
    context.globalAlpha = 1;
    context.clearRect(0, 0, width, height);
    if (this.#door !== null) {
      this.#paintDoor(surface, this.#door.curtain);
      return;
    }
    if (this.#mix <= 0) return;
    context.fillStyle = surface.colors.ground;
    context.fillRect(0, 0, width, height);
    this.#paintFilm(surface, null, share(this.#appeared / APPEAR));
  }

  #paintDoor(surface: Surface, curtain: Curtain): void {
    const { context, width, height } = surface.canvas;
    const mix = easeInOut(share((this.#mix - 0.1) / 0.74));
    const { lane } = curtain;
    const box = {
      x: between(lane.x, 0, mix),
      y: between(lane.y, 0, mix),
      width: between(lane.width, width, mix),
      height: between(lane.height, height, mix),
      radius: between(lane.radius, CORNER * surface.unit, mix)
    };
    if (curtain.day !== null) this.#paintParting(surface, curtain, box);
    context.save();
    roundBox(context, box);
    context.globalAlpha = share(this.#mix / 0.1);
    context.fillStyle = surface.colors.ground;
    context.fill();
    context.clip();
    context.globalAlpha = 1;
    // 여는 동안 명단이 왔으면 다 열린 뒤에 나타난다.
    if (this.#appeared >= APPEAR)
      this.#paintFilm(surface, { ...curtain, mix }, share((this.#mix - 0.8) / 0.2));
    context.restore();
  }

  /** 하루 그림이 넓어지는 무대의 양쪽으로 밀려난다. 줄 아래의 글은 밀리기 전에 사라진다. */
  #paintParting(
    { canvas: { context, width, height }, colors }: Surface,
    { lane, day }: Curtain,
    box: { readonly x: number; readonly width: number }
  ): void {
    if (day === null) return;
    context.fillStyle = colors.outside;
    context.fillRect(0, 0, width, height);
    const right = lane.x + lane.width;
    for (const [from, to, moved] of [
      [0, lane.x, box.x - lane.x],
      [right, width, box.x + box.width - right]
    ] as const) {
      if (to <= from) continue;
      context.save();
      context.beginPath();
      context.rect(from + moved, 0, to - from, height);
      context.clip();
      for (const layer of day.layers) context.drawImage(layer, moved, 0, width, height);
      context.restore();
    }
    const text = 1 - share(this.#mix / 0.17);
    if (text <= 0) return;
    context.globalAlpha = text;
    context.drawImage(day.whole, 0, 0, width, height);
    context.globalAlpha = 1;
  }

  #paintFilm(surface: Surface, opening: Opening | null, appeared: number): void {
    const film = this.#film;
    if (film === null) return;
    const { replay, player } = film;
    const { canvas, unit, colors, font } = surface;
    const { geometry, scenes } = (this.#placed ??= this.#place(surface, replay));
    const { timeline } = player;
    paintReplay(
      frameOf({
        context: canvas.context,
        unit,
        colors,
        font,
        replay,
        timeline,
        geometry,
        shot: shotAt(timeline, player.time),
        opening,
        appeared,
        pickedId: this.#pickedId
      }),
      scenes
    );
  }

  #place({ canvas: { context, width, height }, unit, font }: Surface, replay: Replay) {
    const geometry = geometryOf(replay, { width, height, unit });
    const measure = (text: string, face: string) => {
      context.font = face;
      return context.measureText(text).width;
    };
    return { geometry, scenes: scenesOf({ replay, geometry, font, measure }) };
  }
}
