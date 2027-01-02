/**
 * @module 책임: 업체 전화번호를 출처마다 읽고, 적고, 지우고, 전화에 쓸 번호를 고르는 operation 넷과 번호가 있는 업체 목록을 계약으로 검증하고 transport 독립으로 수행한다(#1685). 쓰기가
 * 됐는지는 돌아온 칸을 보고 말한다.
 */
import {
  operatorFirmPhoneV1Operations,
  type OperatorFirmPhoneEntry,
  type OperatorFirmPhoneHoldersV1Response,
  type OperatorFirmPhoneSourceKind,
  type OperatorFirmPhonesV1Response,
  type SaveOperatorFirmPhoneCommand
} from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';

const operations = operatorFirmPhoneV1Operations;

interface FirmInput {
  readonly supplierPartyId: string;
}

/** 화면에 보이던 그 칸의 `updatedAt`이다. 칸이 없던 화면이었으면 null이다. */
interface SeenInput extends FirmInput {
  readonly seenUpdatedAt: string | null;
}

export interface SaveFirmPhoneInput extends SeenInput {
  readonly command: SaveOperatorFirmPhoneCommand;
}

export interface FirmPhoneSourceInput extends SeenInput {
  readonly source: OperatorFirmPhoneSourceKind;
}

/** `changed-meanwhile`은 화면에 보이던 칸을 그사이 다른 운영자가 바꿔 쓰지 않은 것이다. 어느 쪽이든 지금 칸을 싣는다. */
export interface OperatorFirmPhonesWrite {
  readonly kind: 'written' | 'changed-meanwhile';
  readonly response: OperatorFirmPhonesV1Response;
}

const seenQuery = ({ seenUpdatedAt }: SeenInput) => ({ seen: seenUpdatedAt ?? ('none' as const) });

function writeOf(
  response: OperatorFirmPhonesV1Response,
  kind: OperatorFirmPhoneSourceKind,
  written: (entry: OperatorFirmPhoneEntry | undefined) => boolean
): OperatorFirmPhonesWrite {
  const entry = response.phones.find(({ source }) => source.kind === kind);
  return { kind: written(entry) ? 'written' : 'changed-meanwhile', response };
}

/** 전화번호가 하나라도 적힌 업체들이다. 번호는 오지 않는다. 운영자가 아니면 던진다. */
export function getOperatorFirmPhoneHoldersWith(
  request: ContractRequest,
  input: { readonly signal?: AbortSignal }
): Promise<OperatorFirmPhoneHoldersV1Response> {
  return request({
    operation: operations.listOperatorFirmPhoneHolders,
    path: undefined,
    signal: input.signal
  });
}

export function getOperatorFirmPhonesWith(
  request: ContractRequest,
  input: FirmInput & { readonly signal?: AbortSignal }
): Promise<OperatorFirmPhonesV1Response> {
  return request({
    operation: operations.getOperatorFirmPhones,
    path: { supplierPartyId: input.supplierPartyId },
    signal: input.signal
  });
}

export async function saveOperatorFirmPhoneWith(
  request: ContractRequest,
  input: SaveFirmPhoneInput
): Promise<OperatorFirmPhonesWrite> {
  const response = await request({
    operation: operations.saveOperatorFirmPhone,
    path: { supplierPartyId: input.supplierPartyId },
    query: seenQuery(input),
    body: input.command
  });
  return writeOf(
    response,
    input.command.source.kind,
    (entry) => entry?.state === 'saved' && entry.phoneNumber === input.command.phoneNumber
  );
}

export async function removeOperatorFirmPhoneWith(
  request: ContractRequest,
  input: FirmPhoneSourceInput
): Promise<OperatorFirmPhonesWrite> {
  const response = await request({
    operation: operations.removeOperatorFirmPhone,
    path: { supplierPartyId: input.supplierPartyId, source: input.source },
    query: seenQuery(input)
  });
  return writeOf(response, input.source, (entry) => entry?.state !== 'saved');
}

export async function chooseOperatorFirmPhoneWith(
  request: ContractRequest,
  input: FirmPhoneSourceInput
): Promise<OperatorFirmPhonesWrite> {
  const response = await request({
    operation: operations.chooseOperatorFirmPhone,
    path: { supplierPartyId: input.supplierPartyId },
    query: seenQuery(input),
    body: { source: input.source }
  });
  // 그사이 번호가 바뀌었으면 이미 고른 칸이어도 보고 고른 번호가 아니다.
  return writeOf(
    response,
    input.source,
    (entry) => entry?.state === 'saved' && entry.chosen && entry.updatedAt === input.seenUpdatedAt
  );
}
