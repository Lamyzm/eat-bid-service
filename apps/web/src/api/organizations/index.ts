/** @module 책임: 브라우저가 학교의 지난 공고 결과와 자주 넣는 업체를 읽는 query key와 queryOptions를 소유한다(#1249). */
import { queryOptions } from '@tanstack/react-query';

import { browserRequest } from '../_transport/browser-request';
import { listOrganizationBiddersWith } from './list-organization-bidders';
import {
  listOrganizationRoundsWith,
  type OrganizationRoundsInput
} from './list-organization-rounds';

export type { OrganizationBiddersRead } from './list-organization-bidders';
export type { OrganizationRoundsRead } from './list-organization-rounds';

export const organizationQueries = {
  rounds(input: OrganizationRoundsInput) {
    return queryOptions({
      queryKey: ['organizations', input.organizationId, 'rounds', input] as const,
      queryFn: ({ signal }) => listOrganizationRoundsWith(browserRequest, { ...input, signal })
    });
  },
  bidders(organizationId: string) {
    return queryOptions({
      queryKey: ['organizations', organizationId, 'bidders'] as const,
      queryFn: ({ signal }) =>
        listOrganizationBiddersWith(browserRequest, { organizationId, signal })
    });
  }
};
