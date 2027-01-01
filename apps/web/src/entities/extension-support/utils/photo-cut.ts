/**
 * @module 책임: 설치 사진을 자르고 누를 곳을 두르는 자리를 백분율로 계산한다. 사진 틀의 크기는 창마다 달라지므로 픽셀이 아니라 틀에 대한
 * 비율로 돌려주고, 그리는 부품(`install-photo`)은 값을 그대로 style에 싣기만 한다(#1596).
 */
import type { InstallPhoto, PhotoArea } from './install-steps';

/** 테가 단추에 딱 붙지 않게 사방으로 두는 틈(사진 원본 픽셀)이다. */
const MARK_GAP = 5;
/** 키운 자리가 사진 끝에 닿지 않게 두는 여유(보이는 폭에 대한 비율)다. */
const LENS_EDGE = 0.03;

export interface MarkBox {
  readonly left: string;
  readonly top: string;
  readonly width: string;
  readonly height: string;
}

export interface PhotoCut {
  /** 보이는 부분의 너비 ÷ 높이다. */
  readonly ratio: number;
  readonly image: Pick<MarkBox, 'left' | 'top' | 'width'>;
  readonly mark: MarkBox;
  readonly also: MarkBox | null;
  readonly lens: {
    readonly scale: number;
    /** 키울 때 붙박는 점이다. 사진 가운데로 크게 두되 잘린 틀 밖으로 나가지 않는 자리를 고른다. */
    readonly origin: string;
    /** 테 안에 같은 사진을 다시 까는 바탕의 자리와 크기다. */
    readonly position: string;
    readonly size: string;
  } | null;
}

const percent = (part: number, whole: number) => `${((part / whole) * 100).toFixed(3)}%`;

function boxIn([left, top, width, height]: PhotoArea, [x, y, w, h]: PhotoArea): MarkBox {
  return {
    left: percent(left - x, w),
    top: percent(top - y, h),
    width: percent(width, w),
    height: percent(height, h)
  };
}

/** 한 축에서 키운 자리가 보이는 부분 안에 남게 하는 붙박이 점(0~1)이다. 단추가 끝에 가까우면 안쪽으로 키운다. */
function lensOrigin(
  start: number,
  length: number,
  from: number,
  span: number,
  scale: number
): string {
  const grown = length * (scale - 1);
  const edge = span * LENS_EDGE;
  const least = 1 - (from + span - start - length - edge) / grown;
  const most = (start - from - edge) / grown;
  return `${(Math.max(least, Math.min(most, 0.5)) * 100).toFixed(1)}%`;
}

export function photoCut(photo: InstallPhoto): PhotoCut {
  const { width, height, lens = 1 } = photo;
  const crop = photo.crop ?? [0, 0, width, height];
  const [left, top, markWidth, markHeight] = photo.mark;
  const mark: PhotoArea = [
    left - MARK_GAP,
    top - MARK_GAP,
    markWidth + MARK_GAP * 2,
    markHeight + MARK_GAP * 2
  ];
  return {
    ratio: Number((crop[2] / crop[3]).toFixed(4)),
    image: {
      left: percent(-crop[0], crop[2]),
      top: percent(-crop[1], crop[3]),
      width: percent(width, crop[2])
    },
    mark: boxIn(mark, crop),
    also: photo.also === undefined ? null : boxIn(photo.also, crop),
    lens:
      lens === 1
        ? null
        : {
            scale: lens,
            origin: `${lensOrigin(mark[0], mark[2], crop[0], crop[2], lens)} ${lensOrigin(mark[1], mark[3], crop[1], crop[3], lens)}`,
            position: `${percent(mark[0], width - mark[2])} ${percent(mark[1], height - mark[3])}`,
            size: `${percent(width, mark[2])} auto`
          }
  };
}
