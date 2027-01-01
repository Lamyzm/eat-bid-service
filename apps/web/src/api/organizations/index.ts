/** @module 책임: browser consumer가 쓰는 학교 회차·업체 목록 조회의 TanStack Query 공개 표면을 제공한다. */
import { browserRequest } from '../_transport/browser-request';
import { createOrganizationQueries } from './queries';

export type { OrganizationBiddersRead } from './list-organization-bidders';
export type { OrganizationRoundHistoryRead } from './list-organization-round-history';
export type { OrganizationRoundsRead } from './list-organization-rounds';

export const organizationQueries = createOrganizationQueries(browserRequest);
