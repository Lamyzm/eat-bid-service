/**
 * @module 책임: 이 공고 칸을 여닫을 때 업체마다의 점을 canvas 한 장에 그려 띠와 명단 사이로 옮긴다. 움직이는 중에 다시 누르면 지금 보이는 자리에서 이어 간다. 그림만
 * 덮으므로 누름과 읽어 주는 글은 처음부터 제자리에 있다.
 */
'use client';

import './roster-flight.css';
import { Component, createRef } from 'react';

import {
  FLIGHT_TIME,
  planFlight,
  stopOf,
  stopsAt,
  type FlightStop,
  type FlyingDot
} from '../utils/flight';
import { restingStops, shownStops } from '../utils/flight-stops';

/** 접힘, 펼침, 그리고 다른 칸이 펼쳐져 옆으로 비킨 모습이다. 비킨 칸에는 점이 없다. */
export type RosterView = 'face' | 'full' | 'aside';

/** 펼친 내용을 처음 받는 동안 점이 제자리에서 기다리는 끝이다. 넘으면 점을 옅게 지운다. */
const LONGEST_WAIT = 400;

type Stops = readonly FlightStop[];

/** React가 화면을 바꾸기 바로 전의 자리를 읽어야 해서 class다. 그 때를 주는 hook은 없다(`getSnapshotBeforeUpdate`). */
export class RosterFlight extends Component<{ readonly view: RosterView }> {
  readonly #canvas = createRef<HTMLCanvasElement>();
  #frame = 0;
  #now: readonly FlyingDot[] = [];

  override getSnapshotBeforeUpdate({ view }: { readonly view: RosterView }): Stops | null {
    const place = this.#canvas.current?.parentElement;
    if (!place || view === this.props.view) return null;
    if (view === 'aside' || this.props.view === 'aside') return [];
    return this.#frame === 0 ? shownStops(place) : this.#now.map(stopOf);
  }

  override componentDidUpdate(_props: unknown, _state: unknown, starts: Stops | null) {
    if (starts === null) return;
    this.#stop();
    if (starts.length > 0) this.#fly(starts);
  }

  override componentWillUnmount() {
    this.#stop();
  }

  #stop() {
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.#now = [];
    const canvas = this.#canvas.current;
    if (canvas === null) return;
    canvas.hidden = true;
    canvas.parentElement?.removeAttribute('data-flying');
  }

  #fly(starts: Stops) {
    const canvas = this.#canvas.current;
    const place = canvas?.parentElement;
    const pen = canvas?.getContext('2d');
    if (!canvas || !place || !pen) return;
    place.setAttribute('data-flying', '');
    canvas.hidden = false;
    const { left, top, width, height } = canvas.getBoundingClientRect();
    const dense = window.devicePixelRatio;
    canvas.width = Math.round(width * dense);
    canvas.height = Math.round(height * dense);
    const draw = (dots: readonly FlyingDot[]) => {
      this.#now = dots;
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.clearRect(0, 0, canvas.width, canvas.height);
      pen.setTransform(dense, 0, 0, dense, -left * dense, -top * dense);
      for (const { x, y, radius, opacity, color, nextColor, tint } of dots) {
        pen.beginPath();
        pen.arc(x, y, radius, 0, Math.PI * 2);
        pen.globalAlpha = opacity;
        pen.fillStyle = color;
        pen.fill();
        pen.globalAlpha = opacity * tint;
        pen.fillStyle = nextColor;
        pen.fill();
      }
    };
    draw(stopsAt(planFlight(starts, starts), 0));
    const asked = performance.now();
    let moves: ReturnType<typeof planFlight> | null = null;
    let leftAt = asked;
    const step = (time: number) => {
      if (moves === null) {
        // 그림은 폭을 잰 뒤에, 펼친 내용은 받은 뒤에 선다. 도착할 점이 설 때까지 제자리에서 기다린다.
        const ends = restingStops(place);
        if (ends.length > 0 || time - asked > LONGEST_WAIT) {
          moves = planFlight(starts, ends);
          leftAt = time;
        }
      }
      if (moves !== null) {
        if (time - leftAt >= FLIGHT_TIME) {
          this.#stop();
          return;
        }
        draw(stopsAt(moves, time - leftAt));
      }
      this.#frame = requestAnimationFrame(step);
    };
    this.#frame = requestAnimationFrame(step);
  }

  override render() {
    return (
      <canvas
        ref={this.#canvas}
        aria-hidden
        hidden
        className='pointer-events-none fixed inset-0 z-50 size-full'
      />
    );
  }
}
