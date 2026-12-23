/** @module 책임: browser consumer가 쓰는 분석 조회의 공개 표면과 TanStack Query 항목을 제공한다. */
import { browserRequest } from '../_transport/browser-request';
import { createAwardPointsQueries } from './award-points-queries';
import { createNationalAwardPointsQueries } from './national-award-points-queries';
import { createAnalysisQueries } from './queries';

export type {
  AnalysisComparisonSeries,
  AnalysisDensityCell,
  AnalysisMeta,
  AnalysisTargetPoint,
  AnalysisTimeSeriesAxis,
  AnalysisTimeSeriesV1Response
} from '@eatbid/contracts/api/v1/analysis';
export type {
  AnalysisFilterValue,
  AnalysisItemOptionsV1Response,
  AnalysisOrganizationOptionsV1Response,
  AnalysisRegionOptionsV1Response,
  AnalysisItemCount,
  AnalysisOrganizationOption,
  AnalysisRegionCount,
  AnalysisHistoryPopulation,
  AnalysisHistoryRow,
  AnalysisHistoryV1Response
} from '@eatbid/contracts/api/v1/analysis';
export {
  analysisTimeSeriesQueryOf,
  type AnalysisTimeSeriesQueryInput
} from './find-analysis-time-series';
export type { AnalysisDistributionQueryInput } from './find-analysis-distribution';
export type { AnalysisMonthlyQueryInput } from './find-analysis-monthly';
export type {
  AnalysisDistributionV1Response,
  AnalysisMonthlyV1Response
} from '@eatbid/contracts/api/v1/analysis';
export { analysisHistoryConditionOf, type AnalysisHistoryCondition } from './find-analysis-history';
export { isAnalysisSnapshotChangedError } from './analysis-resource-error';
export {
  analysisItemOptionsQueryOf,
  analysisOrganizationOptionsQueryOf,
  analysisRegionOptionsQueryOf,
  type AnalysisItemOptionsQueryInput,
  type AnalysisOrganizationOptionsQueryInput,
  type AnalysisRegionOptionsQueryInput
} from './find-analysis-options';

/** 브라우저가 쓰는 분석 조회(조건 막대의 판 셋·전체 이력)다. 서버 전용 표면은 `server.ts`가 갖는다. */
export const analysisQueries = createAnalysisQueries(browserRequest);

export type { AreaAwardPointsInput, AreaAwardPointsRead } from './list-area-award-points';
export type {
  AwardPointCondition,
  AwardPointPeriod,
  AwardPointWire
} from '@eatbid/contracts/api/v1/analysis';

/** 공고 상세 지난 낙찰 판의 지역 점이다. 조건을 바꿀 때 브라우저가 다시 읽는다. */
export const awardPointsQueries = createAwardPointsQueries(browserRequest);

export type { NationalAwardPointsInput } from './list-national-award-points';
export type {
  AwardItemKey,
  NationalAreasV1Response,
  NationalAwardMonthlyWire,
  NationalAwardPointsV1Response
} from '@eatbid/contracts/api/v1/analysis';

/** 학교 상세 지난 공고 그림의 전국 낙찰 옅은 점과 그 거름의 지역 목록이다. 켜거나 거름을 바꿀 때 브라우저가 읽는다. */
export const nationalAwardPointsQueries = createNationalAwardPointsQueries(browserRequest);
