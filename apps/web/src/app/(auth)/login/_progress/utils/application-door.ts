/**
 * @module 책임: 로그인한 계정이 이용권을 기다리는 중인지 세션과 준비 상태만으로 판정하고, 아니면 어느 화면으로 가야 하는지 정한다. 신청은 사업장 등록으로 받고
 * 이용권은 운영자가 확인해 연다(#1065).
 */
import type { CurrentSessionV1Response } from '@eatbid/contracts/api/v1/session';

import type { MyReadinessRead } from '@/api/account/server';
import { DASHBOARD_HOME_PATH } from '@/routing/dashboard';

export type ApplicationDoor =
  | { readonly kind: 'waiting'; readonly email: string | null }
  | {
      readonly kind: 'elsewhere';
      readonly route: '/login' | '/account' | typeof DASHBOARD_HOME_PATH;
    };

/**
 * 읽지 못했으면 기다리는 중이라고 말하지 않는다. 이미 이용 중인 사람에게 `신청을 받았어요`가 보이는 쪽이 이 화면을 한 번 못 보는 쪽보다 나쁘다.
 */
export function applicationDoor(
  session: CurrentSessionV1Response,
  readiness: MyReadinessRead | null
): ApplicationDoor {
  if (session.state === 'unauthenticated') return { kind: 'elsewhere', route: '/login' };
  if (session.state === 'uninitialized') return { kind: 'elsewhere', route: '/account' };
  if (readiness?.kind !== 'readiness' || readiness.response.pass.state !== 'none') {
    return { kind: 'elsewhere', route: DASHBOARD_HOME_PATH };
  }
  if (readiness.response.businesses.length === 0) return { kind: 'elsewhere', route: '/account' };
  return { kind: 'waiting', email: session.account.maskedEmail };
}
