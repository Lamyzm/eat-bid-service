/**
 * @module 책임: 심화 분석 '내 지역' 분포 칸의 보기(분포 막대·누적 곡선)를 주소 query `chart`로 읽고 쓰는 parser를 소유한다. 링크로 같은
 * 보기를 나눠 볼 수 있고, 서버가 다시 셀 조건이 아니라 화면 안에서만 바뀌는 상태다. 화면 안 띠와 크게 보기 띠가 같은 보기 이름을 쓴다.
 */
import { parseAsStringLiteral } from 'nuqs';

export const AREA_CHART_VIEWS = ['bars', 'curve'] as const;
export type AreaChartView = (typeof AREA_CHART_VIEWS)[number];

/** 기본은 분포 막대라 주소에 싣지 않는다. */
export const areaChartViewParser = parseAsStringLiteral(AREA_CHART_VIEWS).withDefault('bars');

/** 띠 분절 단추의 보기 이름이다. 화면 안 띠와 크게 보기 띠가 같이 쓴다. */
export const AREA_CHART_VIEW_OPTIONS = [
  { value: 'bars', label: '분포 막대' },
  { value: 'curve', label: '누적 곡선' }
] as const satisfies readonly { value: AreaChartView; label: string }[];
