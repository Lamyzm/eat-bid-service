/** @module 책임: 운영자 계정 이용권 발급·연장·일괄 연장·취소·해지 명령을 계약으로 검증하고 transport 독립으로 수행한다(#376). */
import {
  operatorAccountPassV1Operations,
  type AccountPassCommandResult,
  type BulkAccountPassExtensionResult,
  type BulkExtendAccountPassCommand,
  type CancelAccountPassCommand,
  type ExtendAccountPassCommand,
  type GrantAccountPassCommand,
  type TerminateAccountPassCommand
} from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';

const operations = operatorAccountPassV1Operations;

export async function grantAccountPassWith(
  request: ContractRequest,
  input: { readonly workspaceId: string; readonly command: GrantAccountPassCommand }
): Promise<AccountPassCommandResult> {
  return await request({
    operation: operations.grantAccountPass,
    path: { workspaceId: input.workspaceId },
    body: operations.grantAccountPass.bodySchema.parse(input.command)
  });
}

export async function extendAccountPassWith(
  request: ContractRequest,
  input: { readonly workspaceId: string; readonly command: ExtendAccountPassCommand }
): Promise<AccountPassCommandResult> {
  return await request({
    operation: operations.extendAccountPass,
    path: { workspaceId: input.workspaceId },
    body: operations.extendAccountPass.bodySchema.parse(input.command)
  });
}

export async function cancelAccountPassWith(
  request: ContractRequest,
  input: { readonly workspaceId: string; readonly command: CancelAccountPassCommand }
): Promise<AccountPassCommandResult> {
  return await request({
    operation: operations.cancelAccountPass,
    path: { workspaceId: input.workspaceId },
    body: operations.cancelAccountPass.bodySchema.parse(input.command)
  });
}

export async function terminateAccountPassWith(
  request: ContractRequest,
  input: { readonly workspaceId: string; readonly command: TerminateAccountPassCommand }
): Promise<AccountPassCommandResult> {
  return await request({
    operation: operations.terminateAccountPass,
    path: { workspaceId: input.workspaceId },
    body: operations.terminateAccountPass.bodySchema.parse(input.command)
  });
}

export async function bulkExtendAccountPassesWith(
  request: ContractRequest,
  command: BulkExtendAccountPassCommand
): Promise<BulkAccountPassExtensionResult> {
  return await request({
    operation: operations.bulkExtendAccountPasses,
    path: undefined,
    body: operations.bulkExtendAccountPasses.bodySchema.parse(command)
  });
}
