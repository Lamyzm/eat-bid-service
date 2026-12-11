/** @module 책임: browser consumer가 쓰는 머리 검색 조회와 TanStack Query 공개 표면을 제공한다. */
import { browserRequest } from '../_transport/browser-request';
import { createDirectoryQueries } from './queries';

export type {
  DirectoryArea,
  DirectoryAuction,
  DirectoryKind,
  DirectoryOpenAuction,
  DirectoryOrganization,
  SearchDirectoryV1Response
} from '@eatbid/contracts/api/v1/directory';
export { directoryQueryKeys } from './queries';

export const directoryQueries = createDirectoryQueries(browserRequest);
