/**
 * @module 책임: 내 계정 준비 순서가 읽는 세 조회(준비 상태·운영 문의 번호·연락받을 번호)를 실패를 값으로 바꿔 읽고, 브라우저 캐시가 이어받을
 * 자리(query factory key)와 함께 내준다. 요청 쿠키를 싣는 transport와 요청 범위 memo는 `server.ts`가 넣는다(#317).
 */
import type { MyReadinessV1Response } from '@eatbid/contracts/api/v1/me';

import type { ContractRequest } from '../_transport/request-contract';
import { getMyContactPhoneWith, getMyOperatorContactWith } from './contact';
import { accountQueryKeys, type PrivateWorkspaceScope } from './queries';
import { getMyReadinessWith } from './readiness';

/**
 * 못 읽은 것은 이용권이 없는 것이 아니다. `unread`를 닫힘으로 읽으면 준비 상태 조회 한 번 흔들림에 이용권 있는 고객까지 내 계정에 갇힌다
 * (ADR 0089 사용자 결정 F의 문은 화면 안내이고, 값은 서버 guard가 이용권으로 지킨다).
 */
export type MyReadinessRead =
  | { readonly kind: 'readiness'; readonly response: MyReadinessV1Response }
  | { readonly kind: 'unread' };

export async function readMyReadinessWith(request: ContractRequest): Promise<MyReadinessRead> {
  try {
    return { kind: 'readiness', response: await getMyReadinessWith(request) };
  } catch {
    return { kind: 'unread' };
  }
}

async function settledOrNull<T>(read: Promise<T>): Promise<T | null> {
  try {
    return await read;
  } catch {
    return null;
  }
}

/**
 * 준비 순서 이용권 줄은 세 답이 모두 와야 제 높이가 정해진다. 브라우저가 붙은 뒤에 물으면 줄이 뼈대 한 줄에서 사실·문의·연락받을 번호로
 * 자라며 아래 줄과 사업장 추가 칸을 밀어낸다(CLS). 그래서 첫 페인트 전에 서버가 읽어 넘긴다. 못 읽은 답은 넘기지 않고 브라우저의 같은
 * 조회가 자기 실패 상태로 말한다.
 */
export async function accountBoardReadsWith(
  request: ContractRequest,
  readiness: Promise<MyReadinessRead>,
  scope: PrivateWorkspaceScope
): Promise<readonly { readonly queryKey: readonly unknown[]; readonly data: unknown }[]> {
  const [readinessRead, operatorContact, contactPhone] = await Promise.all([
    readiness,
    settledOrNull(getMyOperatorContactWith(request)),
    settledOrNull(getMyContactPhoneWith(request))
  ]);
  const { principalId, workspaceId } = scope;
  return [
    ...(readinessRead.kind === 'readiness'
      ? [
          {
            queryKey: accountQueryKeys.readiness(principalId, workspaceId),
            data: readinessRead.response
          }
        ]
      : []),
    ...(operatorContact === null
      ? []
      : [
          {
            queryKey: accountQueryKeys.operatorContact(principalId, workspaceId),
            data: operatorContact
          }
        ]),
    ...(contactPhone === null
      ? []
      : [{ queryKey: accountQueryKeys.contactPhone(principalId, workspaceId), data: contactPhone }])
  ];
}
