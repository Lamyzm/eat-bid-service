/**
 * @module 책임: 운영자가 둘러볼 업체 한 장을 주입받은 조회로 읽고, 권한 없음·업체 없음·조회 실패·목록을 화면 상태 하나로 모은다. 상태마다 할 일이 달라 실패를
 * 던지지 않는다.
 */
import type { BidBoardRowWire } from '@eatbid/contracts/api/v1/me';

import type { MyBidBoardRead } from '@/api/account';
import {
  browseTargetOf,
  firmName,
  presentBrowseLine,
  type BrowseLine
} from '@/capabilities/operator-firm-browse';

import { isListedWorkBoard } from './_browse/utils/listed-work-board';

export type BrowseView =
  | {
      readonly kind: 'browse';
      readonly rows: readonly BidBoardRowWire[];
      readonly asOf: string;
      readonly firmName: string;
      readonly line: BrowseLine;
    }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'firm-not-found' }
  | { readonly kind: 'failed' };

export interface BrowseDependencies {
  /** 주소의 `firm` 그대로다. */
  readonly firm: string;
  readonly readBrowse: (firm: string) => Promise<MyBidBoardRead>;
}

export async function loadBrowse({ firm, readBrowse }: BrowseDependencies): Promise<BrowseView> {
  const target = browseTargetOf(firm);
  if (target.kind !== 'firm') return { kind: 'firm-not-found' };
  const read = await readBrowse(target.firmId).catch(() => null);
  if (read === null) return { kind: 'failed' };
  if (read.kind !== 'board') return { kind: read.kind };
  const { response } = read;
  // 응답에 `browse`가 없으면 서버가 `firm`을 읽지 않은 것이다. 내 업체 값을 그 업체 값처럼 보이지 않게 실패로 닫는다.
  if (!isListedWorkBoard(response) || response.browse === undefined) return { kind: 'failed' };
  return {
    kind: 'browse',
    rows: response.rows,
    asOf: response.asOf,
    firmName: firmName(response.browse.firm),
    line: presentBrowseLine(response.browse)
  };
}
