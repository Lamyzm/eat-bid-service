/** @module 책임: browser consumer가 쓰는 운영자 고객·계정 이용권 명령, 사업장 지역 바꾸기, 연락처 설정, 업체 검색·고른 업체 남기기 공개 표면을 제공한다. */
import type {
  OperatorContactSettingV1Response,
  PutOperatorContactSettingCommand,
  AccountPassCommandResult,
  BulkAccountPassExtensionResult,
  BulkExtendAccountPassCommand,
  CancelAccountPassCommand,
  ExtendAccountPassCommand,
  GrantAccountPassCommand,
  OperatorAccountPass,
  OperatorBusinessAreasV1Response,
  OperatorCustomerV1Response,
  OperatorRecentFirmsV1Response,
  TerminateAccountPassCommand
} from '@eatbid/contracts/api/v1/operator';

import { browserRequest } from '../_transport/browser-request';
import {
  bulkExtendAccountPassesWith,
  cancelAccountPassWith,
  extendAccountPassWith,
  grantAccountPassWith,
  terminateAccountPassWith
} from './account-passes';
import { putOperatorContactSettingWith } from './contact-setting';
import { setOperatorBusinessAreasWith } from './business-areas';
import { renameOperatorCustomerWith, revokeOperatorCustomerBusinessWith } from './customers';
import { recordOperatorRecentFirmWith } from './firms';
import { createOperatorQueries } from './queries';

export type {
  AccountPassCommandResult,
  AccountPassGrantReason,
  AccountPassLength,
  AccountPassRejection,
  AccountPassTerminationPoint,
  AccountPassTerminationReason,
  BulkAccountPassExtensionResult,
  OperatorAccountPass,
  OperatorBusinessArea,
  OperatorBusinessAreasV1Response,
  OperatorBusinessStatus,
  OperatorCustomerBusiness,
  OperatorCustomerChangedFilter,
  OperatorCustomerListV1Response,
  OperatorCustomerName,
  OperatorCustomerPassState,
  OperatorCustomerPassSummary,
  OperatorCustomerSort,
  OperatorCustomerStateCounts,
  OperatorCustomerStateFilter,
  OperatorCustomerSummary,
  OperatorCustomerV1Response,
  OperatorFirmCandidate,
  OperatorFirmLedgerRowWire,
  OperatorFirmLedgerV1Response,
  OperatorFirmSearchV1Response,
  OperatorRecentFirm,
  OperatorRecentFirmsV1Response,
  OperatorUnsetBusiness,
  OperatorUnsetBusinessesV1Response,
  SupplierFirm
} from '@eatbid/contracts/api/v1/operator';
export {
  maxAccountPassMonths,
  maxOperatorCustomerNameLength,
  operatorCustomerChangedFilterSchema,
  operatorCustomerSortSchema,
  operatorCustomerStateFilterSchema
} from '@eatbid/contracts/api/v1/operator';
/** 이용권 판의 줄 하나와 변경 기록 하나다. 계약이 이름을 따로 내지 않아 판의 형태에서 꺼낸다. */
export type AccountPass = OperatorAccountPass['passes'][number];
export type AccountPassEvent = OperatorAccountPass['events'][number];
export type {
  OperatorCustomerListInput,
  OperatorCustomerListRead,
  OperatorCustomerRead
} from './customers';
export type { OperatorFirmLedgerRead } from './firm-ledger';
export type { OperatorContactSettingRead } from './contact-setting';
export type {
  BankAccount,
  OperatorContact,
  OperatorContactSettingV1Response,
  PutOperatorContactSettingCommand
} from '@eatbid/contracts/api/v1/operator';
export { bankAccountSchema, phoneNumberInputSchema } from '@eatbid/contracts/api/v1/operator';
export type { OperatorRecentFirmsRead } from './firms';
export { operatorQueryKeys } from './queries';

export const operatorQueries = createOperatorQueries(browserRequest);

/** 운영자가 고른 업체를 최근 본 업체 맨 앞에 남긴다. 같은 업체를 다시 고르면 시각만 바뀐다. */
export function recordOperatorRecentFirm(
  supplierPartyId: string
): Promise<OperatorRecentFirmsV1Response> {
  return recordOperatorRecentFirmWith(browserRequest, { supplierPartyId });
}

export function renameOperatorCustomer(
  workspaceId: string,
  name: string | null
): Promise<OperatorCustomerV1Response> {
  return renameOperatorCustomerWith(browserRequest, { workspaceId, name });
}

export function revokeOperatorCustomerBusiness(
  workspaceId: string,
  registeredBusinessId: string
): Promise<OperatorCustomerV1Response> {
  return revokeOperatorCustomerBusinessWith(browserRequest, { workspaceId, registeredBusinessId });
}

export function grantAccountPass(
  workspaceId: string,
  command: GrantAccountPassCommand
): Promise<AccountPassCommandResult> {
  return grantAccountPassWith(browserRequest, { workspaceId, command });
}

export function extendAccountPass(
  workspaceId: string,
  command: ExtendAccountPassCommand
): Promise<AccountPassCommandResult> {
  return extendAccountPassWith(browserRequest, { workspaceId, command });
}

export function cancelAccountPass(
  workspaceId: string,
  command: CancelAccountPassCommand
): Promise<AccountPassCommandResult> {
  return cancelAccountPassWith(browserRequest, { workspaceId, command });
}

export function terminateAccountPass(
  workspaceId: string,
  command: TerminateAccountPassCommand
): Promise<AccountPassCommandResult> {
  return terminateAccountPassWith(browserRequest, { workspaceId, command });
}

export function bulkExtendAccountPasses(
  command: BulkExtendAccountPassCommand
): Promise<BulkAccountPassExtensionResult> {
  return bulkExtendAccountPassesWith(browserRequest, command);
}

/** 고객에게 보일 운영자 전화번호와 입금 계좌를 통째로 바꾼다. null인 칸은 비운다. */
export function putOperatorContactSetting(
  input: PutOperatorContactSettingCommand
): Promise<OperatorContactSettingV1Response> {
  return putOperatorContactSettingWith(browserRequest, input);
}

/** 사업장 하나의 운영자 지역을 통째로 바꾼다. 빈 배열은 지우기다(#482). */
export function setOperatorBusinessAreas(
  workspaceId: string,
  registeredBusinessId: string,
  codeValueIds: readonly string[]
): Promise<OperatorBusinessAreasV1Response> {
  return setOperatorBusinessAreasWith(browserRequest, {
    workspaceId,
    registeredBusinessId,
    codeValueIds
  });
}
