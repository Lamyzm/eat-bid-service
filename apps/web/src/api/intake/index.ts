/** @module 책임: browser consumer가 쓰는 수집 표지·오늘 수집 조회와 TanStack Query 공개 표면을 제공한다. */
import { browserRequest } from '../_transport/browser-request';
import { createIntakeQueries } from './queries';

export type {
  IntakeFeedGroup,
  IntakeFeedNoticeRow,
  IntakeFeedResultRow,
  IntakeLaneStatus,
  IntakeRegionCounts,
  IntakeRegionsV1Response,
  IntakeState,
  IntakeStatusV1Response,
  IntakeTodayKind,
  IntakeTodayNoticeRow,
  IntakeTodayResultRow,
  IntakeTodayRun,
  IntakeTodaySido,
  IntakeTodayV1Response,
  IntakeVisibleBuilds
} from '@eatbid/contracts/api/v1/intake';
export { intakeQueryKeys } from './queries';
export {
  WHOLE_FEED,
  type IntakeFeedGroupInput,
  type IntakeFeedInput,
  type IntakeFeedPage
} from './read-national-board';
export type { TodayWinnersRead } from './read-today-winners';

export const intakeQueries = createIntakeQueries(browserRequest);
