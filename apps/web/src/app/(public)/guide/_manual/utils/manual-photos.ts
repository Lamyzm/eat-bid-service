/** @module 책임: 설명서 사진의 파일과 크기, 누를 곳의 자리를 소유한다(#1633). 사진은 지어낸 이름만 든 시험 자료로 찍었다. */
import type { PictureBox } from './picture-box';

export interface ManualPhoto {
  readonly src: string;
  readonly width: number;
  readonly height: number;
  /** 주황 테를 두를 자리다. */
  readonly mark: PictureBox;
  /** 화면의 둥근 칸을 통째로 자른 사진이다. 사진 모서리를 그 칸에 맞춘다. */
  readonly tile?: boolean;
}

export const MANUAL_PHOTOS = {
  amount: {
    src: '/guide/amount.webp',
    width: 1110,
    height: 783,
    mark: [0.305, 0.6173, 0.495, 0.1915]
  },
  home: {
    src: '/guide/home.webp',
    width: 1074,
    height: 1200,
    mark: [0.8659, 0.02, 0.1117, 0.1],
    tile: true
  },
  work: {
    src: '/guide/work.webp',
    width: 1074,
    height: 954,
    mark: [0.0056, 0.6156, 0.9888, 0.1476]
  },
  detail: {
    src: '/guide/detail.webp',
    width: 1074,
    height: 1173,
    mark: [0.0503, 0.7396, 0.8994, 0.2247]
  },
  open: {
    src: '/guide/open.webp',
    width: 1110,
    height: 869,
    mark: [0.7041, 0.3716, 0.2695, 0.1486]
  },
  results: {
    src: '/guide/results.webp',
    width: 1074,
    height: 990,
    mark: [0.0223, 0.3341, 0.9553, 0.1974],
    tile: true
  },
  opened: {
    src: '/guide/opened.webp',
    width: 1074,
    height: 867,
    mark: [0.0335, 0.1487, 0.162, 0.1794],
    tile: true
  }
} as const satisfies Readonly<Record<string, ManualPhoto>>;

export type ManualPhotoName = keyof typeof MANUAL_PHOTOS;
