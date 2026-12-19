/**
 * @module 책임: 지난 공고 장부 줄의 eatbid 값을 지금 방식으로 다시 계산한 값(`replay`, PDR-0034)으로 옮긴다 — 성적·결과·학교 화면의
 * `eatbid 값이었다면`이 같은 정의로 세게 한다. 다시 계산한 값을 싣지 않은 응답(배포 중 옛 server)은 이용권 전 값 길(`withPastValue`)을 탄다.
 */
import type { AuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';

import type { LedgerScoreRow } from './ledger-result';
import { withPastValue } from './past-values';

type ReplayRow = Pick<AuctionLedgerRowWire, 'eatbid' | 'beforePass' | 'replay'>;

/**
 * 줄 꼴은 그대로 두고 eatbid 칸만 바꾼다. 값 칸에는 장부 판정(`eatbidStateOf`)이 읽는 재생 낙찰 여부와 표본 안 표시를 함께 싣는다 —
 * 화면 조립이 줄 꼴을 새로 만들지 않고 같은 판정 규칙을 지나게 하려는 것이다. 모델 판 자리에는 값을 낸 모델 id를 둔다.
 */
export function withReplayValue<Row extends ReplayRow>(row: Row): Row {
  const replay = row.replay;
  if (replay === undefined) return withPastValue(row);
  const eatbid: LedgerScoreRow['eatbid'] & Row['eatbid'] =
    replay.state === 'value'
      ? {
          state: 'value',
          value: replay.value,
          modelVersion: replay.modelId,
          won: replay.won,
          inSample: replay.inSample
        }
      : // 다시 계산한 값이 없으면(하한 88% 공고, 아직 다시 계산하지 않은 공고) `계산 전` 갈래다. 이용권 이야기는 앞으로 넣을 공고에만 붙는다.
        { state: 'none', reason: 'not-computed' };
  return { ...row, eatbid, beforePass: null };
}

/** 옮긴 줄의 eatbid 값이 표본 안 달의 값인가. 옮기지 않은 줄은 거짓이다. */
export function inSampleOf(row: Pick<LedgerScoreRow, 'eatbid'>): boolean {
  return row.eatbid.state === 'value' && row.eatbid.inSample === true;
}
