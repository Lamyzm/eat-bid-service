/** @module 책임: browser consumer가 쓰는 개찰일 목록·개찰 하루 조회와 TanStack Query 공개 표면을 제공한다. */
import { browserRequest } from '../_transport/browser-request';
import { createOpeningDayQueries } from './queries';

export type {
  OpeningDayAuctionWire,
  OpeningDayV1Response,
  OpeningDaysV1Response
} from '@eatbid/contracts/api/v1/opening-days';
export type { OpeningDayInput } from './opening-days';
export { openingDayQueryKeys } from './queries';

export const openingDayQueries = createOpeningDayQueries(browserRequest);
