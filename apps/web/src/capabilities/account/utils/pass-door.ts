/**
 * @module 책임: 이용권이 없는 계정에 사이트가 `내 계정`만 여는지(ADR 0089 결정 7·사용자 결정 F)를 세션 답과 준비 상태 답 둘에서 판정한다. 업무
 * 게이트·위 머리 메뉴·찾기 칸이 같은 판정을 써야 문은 닫혔는데 메뉴만 남는 일이 없다.
 */
import type { CurrentSessionRead, MyReadinessRead } from '@/api/account/server';

/** 이용권 판정이 필요한 세션인가. 활성이고 운영자가 아닐 때만 준비 상태를 묻는다 — 나머지는 이 문과 상관없다. */
export function needsPassDoor(session: CurrentSessionRead): boolean {
  return (
    session.kind === 'session' &&
    session.response.state === 'active' &&
    session.response.operator !== true
  );
}

/**
 * 이 계정에 지금 살아 있는 이용권이 없는가. 문(`opensOnlyAccount`)과 달리 운영자도 묻는다 — 운영자 계정도 자기 workspace에 이용권이 없으면
 * 앞으로 넣을 공고의 값이 가려져 보이므로(#1150), 왜 가려졌고 어디서 받는지 한 줄이 필요하다. 준비 상태를 못 읽었으면 없다고 말하지 않는다.
 */
export function passMissing(session: CurrentSessionRead, readiness: MyReadinessRead): boolean {
  if (session.kind !== 'session' || session.response.state !== 'active') return false;
  return readiness.kind === 'readiness' && readiness.response.pass.state !== 'active';
}

/**
 * `내 계정`만 열리는가. 운영자는 이용권과 상관없이 어느 업체 값이든 본다(ADR 0089 결정 7 운영자 줄). 준비 상태를 못 읽었으면 닫지 않는다 — 못
 * 읽은 것을 이용권 없음으로 읽으면 이용권 있는 고객이 조회 한 번 흔들림에 갇힌다.
 */
export function opensOnlyAccount(session: CurrentSessionRead, readiness: MyReadinessRead): boolean {
  if (!needsPassDoor(session)) return false;
  return readiness.kind === 'readiness' && readiness.response.pass.state !== 'active';
}
