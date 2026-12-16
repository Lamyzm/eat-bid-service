/** @module 책임: browser consumer가 쓰는 머리 찾기 조회와 TanStack Query 공개 표면을 제공한다(#938). */
import { browserRequest } from '../_transport/browser-request';
import { createSearchQueries } from './queries';

export type {
  HeadSearchAuctionWire,
  HeadSearchOrganizationWire,
  HeadSearchV1Response
} from '@eatbid/contracts/api/v1/search';
export { searchQueryKeys } from './queries';

export const searchQueries = createSearchQueries(browserRequest);
