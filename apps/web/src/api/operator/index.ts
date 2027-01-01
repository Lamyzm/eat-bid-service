/**
 * @module 책임: browser consumer가 쓰는 운영자 고객·계정 이용권 명령, 자리에 넣고 빼기, 사업장 칸 수·지역 바꾸기, 연락처 설정, 업체 검색·고른 업체 남기기, 확인 대상
 * 넣기·빼기, 수집 관제 조회 공개 표면을 제공한다.
 *
 * @boundary-waiver source-file-size owner=#712 reason="계약 타입 다시 내보내기와 browserRequest를 묶는 한 줄짜리 명령 함수만 있는 공개 표면이라 나누면 소비자 import 자리만 갈라진다" splitTrigger="명령 함수에 조회 조립이나 결과 해석이 들어가거나 업체 영업 명령이 셋을 넘으면 업체 명령을 따로 묶는다"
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
  OperatorAccountSeatsV1Response,
  OperatorBusinessAreasV1Response,
  OperatorBusinessSlotsV1Response,
  OperatorCustomerV1Response,
  OperatorRecentFirmsV1Response,
  OperatorSeatAccount,
  TerminateAccountPassCommand,
  AddOperatorNoteCommand,
  OperatorFirmV1Response,
  OperatorNoteBoardV1Response,
  SetOperatorFirmDeclineCommand,
  SetOperatorFirmPhoneCommand,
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
import {
  addOperatorAccountSeatWith,
  removeOperatorAccountSeatWith,
  type OperatorSeatPlace
} from './account-seats';
import { putOperatorContactSettingWith } from './contact-setting';
import { setOperatorBusinessAreasWith } from './business-areas';
import { setOperatorBusinessSlotsWith } from './business-slots';
import {
  dismissOperatorNewCustomerWith,
  renameOperatorCustomerWith,
  revokeOperatorCustomerBusinessWith,
  type DismissNewCustomerResult
} from './customers';
import {
  clearOperatorFirmPhoneWith,
  setOperatorFirmDeclineWith,
  setOperatorFirmPhoneWith
} from './firm-sales';
import { recordOperatorRecentFirmWith } from './firms';
import {
  addOperatorNoteWith,
  retractOperatorNoteWith,
  type AddOperatorNoteResult,
  type OperatorNoteTarget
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
  ExtendAccountPassCommand,
  AccountPassTerminationReason,
  BulkAccountPassExtensionResult,
  OperatorAccountPass,
  OperatorAccountSeat,
  OperatorAccountSeatsV1Response,
  OperatorBusinessArea,
  OperatorBusinessAreasV1Response,
  OperatorBusinessSlotsV1Response,
  OperatorBusinessStatus,
  OperatorCustomerBusiness,
  OperatorCustomerChange,
  OperatorCustomerChangedFilter,
  OperatorCustomerChangesV1Response,
  OperatorSameNumberCustomer,
  OperatorSeatAccount,
  OperatorSeatsV1Response,
  OperatorCustomerListBusiness,
  OperatorCustomerListV1Response,
  OperatorCustomerName,
  OperatorCustomerPassState,
  OperatorCustomerPassSummary,
  OperatorCustomerSort,
  OperatorCustomerStateCounts,
  OperatorCustomerStateFilter,
  OperatorCustomerSummary,
  OperatorCustomerV1Response,
  OperatorFirm,
  OperatorFirmPhoneSource,
  OperatorFirmListRule,
  OperatorFirmListV1Response,
  OperatorFirmSetAsideReason,
  OperatorListedFirm,
  OperatorFirmCandidate,
  OperatorFirmCustomer,
  OperatorFirmDeclineChange,
  OperatorFirmPhone,
  OperatorFirmSharedCustomersV1Response,
  OperatorFirmV1Response,
  SetOperatorFirmDeclineCommand,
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
  OperatorValueOrderArea,
  OperatorValueOrderAssignment,
  OperatorValueOrderBoardV1Response,
  OperatorValueOrderBusiness,
  OperatorValueOrderCounts,
  OperatorValueOrderExpectation,
  OperatorValueOrderNotice,
  OperatorValueOrderNoticesV1Response,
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
  operatorFirmDeclineReasonMaxLength,
  operatorFirmPhoneSourceSchema,
  operatorFirmPhoneSourceTextMaxLength,
  maxBusinessSlots,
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
export type OperatorBusinessSlotChange = OperatorBusinessSlotsV1Response['changes'][number];
export type {
  OperatorCustomerContact,
  DismissNewCustomerResult,
  OperatorCustomerChangesRead,
  OperatorCustomerListInput,
  OperatorCustomerListRead,
  OperatorCustomerRead
} from './customers';
export type {
  OperatorSeatCustomerRead,
  OperatorSeatItem,
  OperatorSeatPlace,
  OperatorSeatsRead
} from './account-seats';
export type { OperatorFirmLedgerRead } from './firm-ledger';
export type { OperatorFirmListRead } from './firm-list';
export type {
  OperatorFirmSharedCustomersRead,
  OperatorSharedAttemptsRead,
  OperatorSharedAttemptsSource,
  OperatorSharedCustomersRead
} from './shared-customers';
export type { OperatorFirmRead } from './firm-sales';
export type { OperatorTaskListInput, OperatorTaskListRead } from './tasks';
export type { AddOperatorNoteResult, OperatorNoteBoardRead, OperatorNoteTarget } from './notes';
export type { CollectionBoardRead, CollectionSourceRead } from './collection-monitor';
export type {
  OperatorValueOrderBoardInput,
  OperatorValueOrderBoardRead,
  OperatorValueOrderNoticesInput,
  OperatorValueOrderNoticesRead
} from './value-orders';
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

/** 고객이나 업체에 연락 기록 한 줄을 남긴다. 같은 `requestId`를 다시 보내면 처음 남긴 줄이 그대로다. */
export function addOperatorNote(
  target: OperatorNoteTarget,
  command: AddOperatorNoteCommand
): Promise<AddOperatorNoteResult> {
  return addOperatorNoteWith(browserRequest, { target, command });
}

/** 전화하지 않을 업체로 표시하거나 표시를 푼다. 표시하면 서버가 같은 거래로 다시 연락할 날을 비운다. */
export function setOperatorFirmDecline(
  supplierPartyId: string,
  command: SetOperatorFirmDeclineCommand
): Promise<OperatorFirmV1Response> {
  return setOperatorFirmDeclineWith(browserRequest, { supplierPartyId, command });
}

/** 운영자가 찾은 업체 전화번호를 적는다. 정본 꼴(`phoneNumberInputSchema`로 맞춘 값)만 보낸다. */
export function setOperatorFirmPhone(
  supplierPartyId: string,
  command: SetOperatorFirmPhoneCommand
): Promise<OperatorFirmV1Response> {
  return setOperatorFirmPhoneWith(browserRequest, { supplierPartyId, command });
}

export function clearOperatorFirmPhone(supplierPartyId: string): Promise<OperatorFirmV1Response> {
  return clearOperatorFirmPhoneWith(browserRequest, { supplierPartyId });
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
/** 기간을 주지 않으면 서버가 지난 1년으로 넣는다. 더 긴 기간은 영업 상담에서 운영자가 고른다(#1041). */
export function addValueCheckTarget(
  businessNumber: string,
  reason: string,
  periodMonths?: 12 | 24 | 36
): Promise<ValueCheckCommandResult> {
  return addValueCheckTargetWith(browserRequest, {
    businessNumber,
    reason,
    ...(periodMonths === undefined ? {} : { periodMonths })
  });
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

/** 고객 계정에 함께 등록할 수 있는 사업장 칸 수를 바꾼다. 바꾼 뒤의 칸 수와 기록을 돌려받는다(#1445). */
export function setOperatorBusinessSlots(
  workspaceId: string,
  slots: number
): Promise<OperatorBusinessSlotsV1Response> {
  return setOperatorBusinessSlotsWith(browserRequest, { workspaceId, slots });
}

/** 고객을 지역과 품목 자리 하나에 넣는다. 다른 고객이 있어도 들어간다(ADR 0152). */
export function addOperatorAccountSeat(
  input: OperatorSeatPlace & { readonly workspaceId: string }
): Promise<OperatorAccountSeatsV1Response> {
  return addOperatorAccountSeatWith(browserRequest, input);
}

export function removeOperatorAccountSeat(
  input: Pick<OperatorSeatAccount, 'workspaceId' | 'accountSeatId'>
): Promise<OperatorAccountSeatsV1Response> {
  return removeOperatorAccountSeatWith(browserRequest, input);
}
