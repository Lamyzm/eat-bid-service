/**
 * @module 책임: 공고 줄 하나를 그림의 점(낙찰 투찰률·내가 넣은 값·하한미달)과 공고마다 짧은 하한선으로 옮긴다. 점 색 뜻은 두 쓰임이 같다.
 */
import { dayX, spread, type MonthColumn, type YScale } from './rate-scale';
import type { RateMonth } from './rate-months';
import { describeNotice } from './rate-text';
import { isBelowFloor, milliOf } from './rate-values';

/** `notice-points`: 공고 하나 = 점 하나(학교). `month-averages`: 달 평균 선 + 넣은 공고 점(심화 분석). */
/** 학교 낙찰 투찰률 점·내 점, 심화 분석 넣은 공고 점의 반지름이다. 점 지름 8px 이상(dataviz 표지 규칙). */
const WINNING_RADIUS = 6;
const MINE_RADIUS = 4.5;
const SUBMITTED_RADIUS = 4;

export type RateChartForm = 'notice-points' | 'month-averages';

export type Dot = {
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly tone: 'winning' | 'mine' | 'mine-won' | 'submitted' | 'below';
  readonly title: string;
  /** 반지름이다. 학교에서 내 점은 낙찰 점보다 작게 그려 같은 공고 두 점이 붙어도 파랑 테가 남는다(#306 판정). */
  readonly r: number;
};

export type FloorMark = {
  readonly key: string;
  readonly x1: number;
  readonly x2: number;
  readonly y: number;
};

/** 띠·점이 달 칸에서 차지하는 폭이다. 칸이 넓어도 110px을 넘기지 않아 이웃 달과 떨어져 보이게 한다. */
export function bandWidthOf(column: MonthColumn): number {
  return Math.min(110, column.width * 0.72);
}

export function noticeMarks(form: RateChartForm, column: MonthColumn, month: RateMonth, scale: YScale) {
  const dots: Dot[] = [];
  const floorMarks: FloorMark[] = [];
  const bandWidth = bandWidthOf(column);
  for (const notice of month.notices) {
    const x =
      form === 'notice-points'
        ? dayX(column, notice.closedOn)
        : column.center + (spread(notice.id) - 0.5) * bandWidth * 0.86;
    const below = isBelowFloor(notice);
    if (form === 'notice-points') {
      const half = Math.min(36, column.width * 0.82) / 2;
      floorMarks.push({
        key: notice.id,
        x1: x - half,
        x2: x + half,
        y: scale.y(milliOf(notice.floor))
      });
      if (notice.winning !== null && !notice.mineWon) {
        dots.push({
          key: `${notice.id}-win`,
          x,
          y: scale.y(milliOf(notice.winning)),
          tone: 'winning',
          title: describeNotice(notice, 'winning'),
          r: WINNING_RADIUS
        });
      }
    }
    if (notice.mine !== null) {
      const tone = below
        ? 'below'
        : notice.mineWon
          ? 'mine-won'
          : form === 'notice-points'
            ? 'mine'
            : 'submitted';
      dots.push({
        key: `${notice.id}-mine`,
        x,
        y: scale.y(milliOf(notice.mine)),
        tone,
        title: describeNotice(notice, 'mine'),
        r: form === 'notice-points' ? MINE_RADIUS : SUBMITTED_RADIUS
      });
    }
  }
  return { dots, floorMarks };
}
