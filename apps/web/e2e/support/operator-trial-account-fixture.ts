/**
 * @module 책임: 체험 계정이 있는 운영자에게 그 계정의 번호를 답하는 브라우저 검증 전용 fixture 응답기다(ADR 0159 결정 7). 체험 계정의 화면 자료는 번호 7의 고객
 * 표본(`operator-customer-fixture.ts`)을 함께 쓴다. 제품 코드는 import하지 않는다.
 *
 * 그 밖의 운영자에게는 아직 만들지 않은 계정으로 답한다. 번호 7은 다른 시험이 고객으로 검사한다.
 */
import { operatorTrialAccountV1Operations } from '@eatbid/contracts/api/v1/operator';

import { CUSTOMER_WORKSPACE_ID } from './operator-customer-fixture';
import { SEATS_SESSION_COOKIE_VALUE } from './operator-seats-fixture';
import { SESSION_COOKIE_NAME } from './session-fixture';

/** 고객 목록까지 답을 받도록 자리 화면 계정의 값으로 시작한다. */
export const TRIAL_SESSION_COOKIE_VALUE = `${SEATS_SESSION_COOKIE_VALUE}-trial`;

const findOperation = operatorTrialAccountV1Operations.getOperatorTrialAccount;

export function operatorTrialAccountResponse(request: Request): Response | undefined {
  if (request.method !== 'GET' || new URL(request.url).pathname !== findOperation.openApiPath)
    return;
  const hasTrial = (request.headers.get('cookie') ?? '').includes(
    `${SESSION_COOKIE_NAME}=${TRIAL_SESSION_COOKIE_VALUE}`
  );
  return Response.json(
    findOperation.successResponses[200].schema.parse({
      workspaceId: hasTrial ? CUSTOMER_WORKSPACE_ID : null
    })
  );
}
