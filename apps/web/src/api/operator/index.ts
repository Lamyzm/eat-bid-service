/**
 * @module 책임: browser consumer가 쓰는 운영자 고객·계정 이용권 명령, 사업장 지역 바꾸기, 연락처 설정, 업체 검색·고른 업체 남기기, 확인 대상
 * 넣기·빼기, 수집 관제 조회 공개 표면을 제공한다.
 */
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
  TerminateAccountPassCommand,
  AddOperatorNoteCommand,
  OperatorNoteBoardV1Response,
  ValueCheckCommandResult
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
import {
  dismissOperatorNewCustomerWith,
  renameOperatorCustomerWith,
  revokeOperatorCustomerBusinessWith,
  type DismissNewCustomerResult
} from './customers';
import { recordOperatorRecentFirmWith } from './firms';
import {
  addOperatorCustomerNoteWith,
  retractOperatorNoteWith,
  type AddOperatorNoteResult
} from './notes';
import { createOperatorQueries } from './queries';
import { addValueCheckTargetWith, removeValueCheckTargetWith } from './value-check';

export type {
  CollectionBoardV1Response,
  CollectionExpectation,
  CollectionFailedTick,
  CollectionPublishedTick,
  CollectionSourceDetailV1Response,
  CollectionSourceSummary,
  CollectionTick,
  CollectionUnfinishedTick,
  MonitoringViolation,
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
  OperatorCustomerChange,
  OperatorCustomerChangedFilter,
  OperatorCustomerChangesV1Response,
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
  OperatorFollowUpChoice,
  OperatorCustomerNoteMatch,
  OperatorNote,
  OperatorNoteBoardV1Response,
  OperatorNoteChannel,
  OperatorRetractedNote,
  OperatorFirmLedgerRowWire,
  OperatorFirmLedgerV1Response,
  OperatorFirmSearchV1Response,
  OperatorRecentFirm,
  OperatorRecentFirmsV1Response,
  OperatorCustomerSharedCustomersV1Response,
  OperatorSharedAttempt,
  OperatorSharedAttemptsV1Response,
  OperatorSharedBasis,
  OperatorSharedBusiness,
  OperatorSharedCounterpart,
  OperatorSharedStanding,
  OperatorSharedSummary,
  OperatorSharedUncountable,
  OperatorTask,
  OperatorTaskCustomer,
  OperatorTaskFirm,
  OperatorTaskKind,
  OperatorTaskLastContact,
  OperatorTaskListV1Response,
  SupplierFirm,
  ValueCheckCommandResult,
  ValueCheckScoreMonth,
  ValueCheckScoreV1Response,
  ValueCheckStatus,
  ValueCheckTarget,
  ValueCheckTargetsV1Response
} from '@eatbid/contracts/api/v1/operator';
export {
  maxAccountPassMonths,
  maxOperatorNoteBodyLength,
  maxOperatorCustomerNameLength,
  operatorCustomerChangedFilterSchema,
  operatorCustomerSortSchema,
  operatorCustomerStateFilterSchema,
  operatorTaskKindSchema,
  operatorTaskPageSize
} from '@eatbid/contracts/api/v1/operator';
/** 이용권 판의 줄 하나와 변경 기록 하나다. 계약이 이름을 따로 내지 않아 판의 형태에서 꺼낸다. */
export type AccountPass = OperatorAccountPass['passes'][number];
export type AccountPassEvent = OperatorAccountPass['events'][number];
export type {
  DismissNewCustomerResult,
  OperatorCustomerChangesRead,
  OperatorCustomerListInput,
  OperatorCustomerListRead,
  OperatorCustomerRead
} from './customers';
export type { OperatorFirmLedgerRead } from './firm-ledger';
export type { OperatorSharedAttemptsRead, OperatorSharedCustomersRead } from './shared-customers';
export type { OperatorTaskListInput, OperatorTaskListRead } from './tasks';
export type { AddOperatorNoteResult, OperatorNoteBoardRead } from './notes';
export type { CollectionBoardRead, CollectionSourceRead } from './collection-monitor';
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

/** 고객에게 연락 기록 한 줄을 남긴다. 같은 `requestId`를 다시 보내면 처음 남긴 줄이 그대로다. */
export function addOperatorCustomerNote(
  workspaceId: string,
  command: AddOperatorNoteCommand
): Promise<AddOperatorNoteResult> {
  return addOperatorCustomerNoteWith(browserRequest, { workspaceId, command });
}

/** 기록 한 줄의 글을 가린다. 다시 연락할 날은 바뀌지 않는다. */
export function retractOperatorNote(noteId: string): Promise<OperatorNoteBoardV1Response> {
  return retractOperatorNoteWith(browserRequest, { noteId });
}

/** 고객을 새 고객에서 뺀다. 이용권을 받은 고객이면 `not-new`다. */
export function dismissOperatorNewCustomer(workspaceId: string): Promise<DismissNewCustomerResult> {
  return dismissOperatorNewCustomerWith(browserRequest, { workspaceId });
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

/** 업체를 확인 대상으로 넣는다. 5분 예약이 집어 지난 12달을 다시 계산한다. */
export function addValueCheckTarget(
  businessNumber: string,
  reason: string
): Promise<ValueCheckCommandResult> {
  return addValueCheckTargetWith(browserRequest, { businessNumber, reason });
}

/** 확인 대상에서 뺀다. 실패한 줄은 다시 집지 않으므로 다시 계산은 빼고 다시 넣는 것이다. */
export function removeValueCheckTarget(
  valueCheckTargetId: string
): Promise<ValueCheckCommandResult> {
  return removeValueCheckTargetWith(browserRequest, { valueCheckTargetId });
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
