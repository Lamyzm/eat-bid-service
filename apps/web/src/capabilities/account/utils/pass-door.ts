/**
 * @module 책임: 이 계정에 지금 살아 있는 이용권이 없는지를 세션 답과 준비 상태 답 둘에서 판정한다. 이용권이 없어도 사이트는 모두 열리고
 * (2026-12-19 사장님 결정, #1157 — ADR 0089 사용자 결정 F를 뒤집음) 앞으로 넣을 값만 가려진다. 이 판정은 그 까닭을 말하는 한 줄이 쓴다.
 * 값을 줄지 말지는 서버가 계정 이용권으로 정한다 — 이 판정은 화면 글을 고를 뿐 값을 열지 않는다.
 */
import type { CurrentSessionRead, MyReadinessRead } from '@/api/account/server';

/**
 * 이 계정에 지금 살아 있는 이용권이 없는가. 운영자도 묻는다 — 운영자 계정도 자기 workspace에 이용권이 없으면 앞으로 넣을 공고의 값이
 * 가려져 보이므로(#1150), 왜 가려졌고 어디서 받는지 한 줄이 필요하다. 준비 상태를 못 읽었으면 없다고 말하지 않는다.
 */
export function passMissing(session: CurrentSessionRead, readiness: MyReadinessRead): boolean {
  if (session.kind !== 'session' || session.response.state !== 'active') return false;
  return readiness.kind === 'readiness' && readiness.response.pass.state !== 'active';
}
