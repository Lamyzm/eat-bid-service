/** @module 책임: 공고가 지금 어느 단계인지(개찰 전, 명단 대기, 명단 공개, 유찰)를 내 결과 응답에서 하나로 정한다. 머리의 표지와 첫 칸이 같은 단계를 말한다. */
import type { MyAuctionOutcomeV1Response } from '@eatbid/contracts/api/v1/me';

export type AuctionStage = 'before' | 'waiting' | 'opened' | 'failed';

export const STAGE_TEXT = {
  before: '개찰 전',
  waiting: '명단 나오기 전',
  opened: '명단 공개',
  failed: '유찰'
} as const satisfies Record<AuctionStage, string>;

export function stageOf(outcome: MyAuctionOutcomeV1Response): AuctionStage {
  switch (outcome.state) {
    case 'not-opened':
      return 'before';
    case 'roster-pending':
      return 'waiting';
    case 'opened':
      return outcome.outcome.state === 'failed' ? 'failed' : 'opened';
  }
}
