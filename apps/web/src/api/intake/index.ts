/** @module 책임: browser consumer가 쓰는 수집 표지 조회와 TanStack Query 공개 표면을 제공한다. */
import { browserRequest } from '../_transport/browser-request';
import { createIntakeQueries } from './queries';

export type {
  IntakeLaneStatus,
  IntakeState,
  IntakeStatusV1Response,
  IntakeVisibleBuilds
} from '@eatbid/contracts/api/v1/intake';
export { intakeQueryKeys } from './queries';

export const intakeQueries = createIntakeQueries(browserRequest);
