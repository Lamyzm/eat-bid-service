/** @module 책임: 업체에 보낼 투찰 기록 링크를 읽고, 만들거나 늘리고, 끄는 operation 셋을 계약으로 검증하고 transport 독립으로 수행한다(ADR 0163). */
import {
  operatorFirmRecordLinkV1Operations,
  type IssueOperatorFirmRecordLinkOutcome,
  type OperatorFirmRecordLinkV1Response
} from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';

const operations = operatorFirmRecordLinkV1Operations;

export function getOperatorFirmRecordLinkWith(
  request: ContractRequest,
  input: { readonly supplierPartyId: string; readonly signal?: AbortSignal }
): Promise<OperatorFirmRecordLinkV1Response> {
  return request({
    operation: operations.getOperatorFirmRecordLink,
    path: { supplierPartyId: input.supplierPartyId },
    signal: input.signal
  });
}

export function issueOperatorFirmRecordLinkWith(
  request: ContractRequest,
  supplierPartyId: string
): Promise<IssueOperatorFirmRecordLinkOutcome> {
  return request({
    operation: operations.issueOperatorFirmRecordLink,
    path: { supplierPartyId }
  });
}

export function revokeOperatorFirmRecordLinkWith(
  request: ContractRequest,
  supplierPartyId: string
): Promise<OperatorFirmRecordLinkV1Response> {
  return request({
    operation: operations.revokeOperatorFirmRecordLink,
    path: { supplierPartyId }
  });
}
