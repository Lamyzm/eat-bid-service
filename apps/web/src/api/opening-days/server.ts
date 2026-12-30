/** @module 책임: RSC가 세션 쿠키를 실어 읽는 개찰일 목록을 제공한다. 로그인 뒤에만 여는 읽기라 `use cache`를 쓰지 않는다(ADR 0028 §4). */
import 'server-only';

import type { OpeningDaysV1Response } from '@eatbid/contracts/api/v1/opening-days';

import { privateServerRequest } from '../_transport/private-server-request.server';
import { listOpeningDaysWith } from './opening-days';

export { openingDayQueryKeys } from './queries';

export async function listOpeningDaysFromServer(): Promise<OpeningDaysV1Response> {
  return await listOpeningDaysWith(privateServerRequest);
}
