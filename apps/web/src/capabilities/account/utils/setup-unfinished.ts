/** @module 책임: 내 계정에 할 일이 남았는지(이용권이 없거나 크롬 확장이 아직 연결 전)를 준비 상태 응답에서 정한다. */
import type { MyReadinessV1Response } from '@/api/account';
import { isEveryBusinessConnected } from '@/entities/extension-support/utils/extension-connected';

export function isSetupUnfinished({ pass, businesses }: MyReadinessV1Response): boolean {
  return pass.state !== 'active' || !isEveryBusinessConnected(businesses);
}
