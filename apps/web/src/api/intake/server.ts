/** @module 책임: RSC에서만 쓰는, 세션 쿠키를 실어 나르는 오늘 수집과 홈 전국 칸의 첫 읽기를 제공한다(web redesign 05 §5.5, #1182). */
import 'server-only';

import type {
  IntakeOpeningsV1Response,
  IntakeStatusV1Response,
  IntakeTodayV1Response
} from '@eatbid/contracts/api/v1/intake';

import { privateServerRequest } from '../_transport/private-server-request.server';
import { getIntakeOpeningsWith } from './get-intake-openings';
import { getIntakeMarksWith } from './get-intake-status';
import { listTodayIntakeWith, type TodayIntakeInput } from './list-today-intake';
import { ALL_NOTICES, listRecentNoticesWith, type RecentNoticesRead } from './read-today-intake';

export { intakeQueryKeys } from './queries';
export { ALL_NOTICES } from './read-today-intake';

/**
 * 계정과 무관한 공개 사실이지만 로그인 뒤에만 여는 읽기다. `use cache` 안에서는 요청 쿠키를 읽을 수 없어 게이트 앞에 익명으로 닿으므로
 * (ADR 0028 §4) 쿠키를 실어 나르는 `privateServerRequest`로 읽고 캐시하지 않는다 — 수집 회차마다 바뀌는 사실이기도 하다.
 */
export async function listTodayIntakeFromServer(
  input: Omit<TodayIntakeInput, 'signal'>
): Promise<IntakeTodayV1Response> {
  return await listTodayIntakeWith(privateServerRequest, input);
}

/** 홈의 전국 칸이 처음 그릴 세 읽기다. 위와 같은 까닭으로 캐시하지 않는다. */
export async function getIntakeOpeningsFromServer(): Promise<IntakeOpeningsV1Response> {
  return await getIntakeOpeningsWith(privateServerRequest);
}

export async function listRecentNoticesFromServer(): Promise<RecentNoticesRead> {
  return await listRecentNoticesWith(privateServerRequest, ALL_NOTICES);
}

export async function getIntakeMarksFromServer(): Promise<IntakeStatusV1Response> {
  return await getIntakeMarksWith(privateServerRequest);
}
