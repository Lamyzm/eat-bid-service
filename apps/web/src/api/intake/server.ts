/** @module 책임: RSC에서만 쓰는, 세션 쿠키를 실어 나르는 오늘 수집 첫 읽기를 제공한다(web redesign 05 §5.5). */
import 'server-only';

import type { IntakeTodayV1Response } from '@eatbid/contracts/api/v1/intake';

import { privateServerRequest } from '../_transport/private-server-request.server';
import { listTodayIntakeWith, type TodayIntakeInput } from './list-today-intake';

export { intakeQueryKeys } from './queries';

/**
 * 계정과 무관한 공개 사실이지만 로그인 뒤에만 여는 읽기다. `use cache` 안에서는 요청 쿠키를 읽을 수 없어 게이트 앞에 익명으로 닿으므로
 * (ADR 0028 §4) 쿠키를 실어 나르는 `privateServerRequest`로 읽고 캐시하지 않는다 — 수집 회차마다 바뀌는 사실이기도 하다.
 */
export async function listTodayIntakeFromServer(
  input: Omit<TodayIntakeInput, 'signal'>
): Promise<IntakeTodayV1Response> {
  return await listTodayIntakeWith(privateServerRequest, input);
}
