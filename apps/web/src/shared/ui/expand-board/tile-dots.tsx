/**
 * @module 책임: 칸을 여닫을 때 기본 모습의 점 그림과 펼친 내용의 점 그림을 잇는다. 여닫기 직전에 보이던 자리를 재고, 새 그림이 서면 그 자리로 점을 보낸다. 나는
 * 동안에는 두 그림(`data-dots`)을 감춰 같은 점이 두 번 보이지 않게 한다. 점이 어디에 있는지는 칸 폴더가 읽어 준다(`TileDotPlaces`).
 */
'use client';

import { Component, type RefObject } from 'react';

import { flyDots, type DotFlight, type DotPlace, type DotScene } from './dot-flight';

/** 두 그림의 점은 같은 차례로 읽는다. 차례가 같은 점끼리 이어진다. */
export interface TileDotPlaces {
  readonly face: (tile: HTMLElement) => DotPlace;
  readonly full: (tile: HTMLElement) => DotPlace;
}

interface TileDotsProps {
  readonly tile: RefObject<HTMLElement | null>;
  readonly isOpen: boolean;
  readonly places: TileDotPlaces;
}

const FLYING = 'data-dots-flying';

const read = ({ isOpen, places }: TileDotsProps, tile: HTMLElement): DotPlace =>
  isOpen ? places.full(tile) : places.face(tile);

/** 칸이 자리를 옮기는 중이어도 다 옮긴 뒤의 자리를 읽는다. Motion은 안쪽 층(`tile-body`)에도 되돌리는 transform을 건다. */
function atRest<T>(tile: HTMLElement, measure: () => T): T {
  const moving = [tile, ...tile.querySelectorAll<HTMLElement>(':scope > [data-slot="tile-body"]')];
  const transforms = moving.map(({ style }) => style.transform);
  for (const { style } of moving) style.transform = 'none';
  const measured = measure();
  for (const [index, { style }] of moving.entries()) style.transform = transforms[index] ?? '';
  return measured;
}

/** class인 까닭은 `getSnapshotBeforeUpdate`다. 앞 그림이 문서에서 빠지기 직전에 자리를 재는 일은 hook으로 할 수 없다. */
export class TileDots extends Component<TileDotsProps> {
  private flight: DotFlight | null = null;

  override getSnapshotBeforeUpdate(before: TileDotsProps): DotScene | null {
    const tile = this.props.tile.current;
    if (before.isOpen === this.props.isOpen || tile === null) return null;
    const frame = tile.getBoundingClientRect();
    if (this.flight !== null) return { dots: this.flight.now(), frame };
    const place = read(before, tile);
    return place.kind === 'dots' ? { dots: place.dots, frame } : null;
  }

  override componentDidUpdate(before: TileDotsProps, _state: unknown, from: DotScene | null): void {
    const { props } = this;
    if (before.isOpen === props.isOpen) {
      // 나는 동안 자료가 바뀌면(사업장을 바꿈, 새 결과) 점의 수와 자리가 다르다.
      if (before.places !== props.places) this.flight?.stop();
      return;
    }
    this.flight?.stop();
    const tile = props.tile.current;
    if (tile === null || from === null || from.dots.length === 0) return;
    tile.toggleAttribute(FLYING, true);
    // Motion은 이 commit이 끝난 뒤, 화면을 그리기 전에 칸을 떠나던 자리로 되돌려 놓는다. 그 전에 재면 칸이 이미 새 자리에 있다.
    let isCommitting = true;
    let isOver = false;
    const flight = flyDots({
      from,
      rest: atRest(tile, () => tile.getBoundingClientRect()),
      frameNow: () => (isCommitting ? from.frame : tile.getBoundingClientRect()),
      findPlace: () => {
        const place = atRest(tile, () => read(props, tile));
        return place.kind === 'dots' && place.dots.length !== from.dots.length
          ? { kind: 'none' }
          : place;
      },
      bend: props.isOpen ? 1 : -1,
      onEnd: () => {
        isOver = true;
        tile.removeAttribute(FLYING);
        this.flight = null;
      }
    });
    isCommitting = false;
    this.flight = isOver ? null : flight;
  }

  override componentWillUnmount(): void {
    this.flight?.stop();
  }

  override render() {
    return null;
  }
}
