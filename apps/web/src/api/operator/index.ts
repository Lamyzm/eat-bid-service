/** @module 책임: browser consumer가 쓰는 운영자 시장 자리 명령(주기·연장·회수)과 업체 검색·고른 업체 남기기 공개 표면을 제공한다. */
import type {
  ExtendMarketSeatCommand,
  OperatorContactSettingV1Response,
  PutOperatorContactSettingCommand,
  GrantMarketSeatCommand,
  MarketSeatCommandResult,
  OperatorRecentFirmsV1Response,
  RevokeMarketSeatCommand
} from '@eatbid/contracts/api/v1/operator';

import { browserRequest } from '../_transport/browser-request';
import { putOperatorContactSettingWith } from './contact-setting';
import { recordOperatorRecentFirmWith } from './firms';
import { extendMarketSeatWith, grantMarketSeatWith, revokeMarketSeatWith } from './market-seats';
import { createOperatorQueries } from './queries';

export type {
  ExtendMarketSeatCommand,
  GrantMarketSeatCommand,
  MarketSeatCommandResult,
  MarketSeatItem,
  MarketSeatReason,
  MarketSeatRejection,
  OperatorFirmCandidate,
  OperatorFirmLedgerRowWire,
  OperatorFirmLedgerV1Response,
  OperatorFirmSearchV1Response,
  OperatorMarketSeat,
  OperatorRecentFirm,
  OperatorRecentFirmsV1Response,
  OperatorWorkspace,
  RevokeMarketSeatCommand,
  SupplierFirm
} from '@eatbid/contracts/api/v1/operator';
export { AUCTION_ITEM_ATOMS, maxMarketSeatMonths, type AuctionItemAtom } from '@eatbid/contracts/api/v1/operator';
export type { OperatorMarketSeatsRead } from './market-seats';
export type { OperatorFirmLedgerRead } from './firm-ledger';
export type { OperatorContactSettingRead } from './contact-setting';
export type { BankAccount, OperatorContact, OperatorContactSettingV1Response, PutOperatorContactSettingCommand } from '@eatbid/contracts/api/v1/operator';
export { bankAccountSchema, phoneNumberInputSchema } from '@eatbid/contracts/api/v1/operator';
export type { OperatorRecentFirmsRead } from './firms';
export { operatorQueryKeys } from './queries';

export const operatorQueries = createOperatorQueries(browserRequest);

/** 운영자가 고른 업체를 최근 본 업체 맨 앞에 남긴다. 같은 업체를 다시 고르면 시각만 바뀐다. */
export function recordOperatorRecentFirm(supplierPartyId: string): Promise<OperatorRecentFirmsV1Response> {
  return recordOperatorRecentFirmWith(browserRequest, { supplierPartyId });
}

export function grantMarketSeat(input: GrantMarketSeatCommand): Promise<MarketSeatCommandResult> {
  return grantMarketSeatWith(browserRequest, input);
}

export function extendMarketSeat(marketSeatId: string, command: ExtendMarketSeatCommand): Promise<MarketSeatCommandResult> {
  return extendMarketSeatWith(browserRequest, { marketSeatId, command });
}

export function revokeMarketSeat(marketSeatId: string, command: RevokeMarketSeatCommand): Promise<MarketSeatCommandResult> {
  return revokeMarketSeatWith(browserRequest, { marketSeatId, command });
}

/** 고객에게 보일 운영자 전화번호와 입금 계좌를 통째로 바꾼다. null인 칸은 비운다. */
export function putOperatorContactSetting(input: PutOperatorContactSettingCommand): Promise<OperatorContactSettingV1Response> {
  return putOperatorContactSettingWith(browserRequest, input);
}
