/**
 * @module 책임: 운영 화면 다섯(할 일·고객 목록·고객 한 명·자리·설정)이 읽는 operation이 503으로 끊기게 재현하는 브라우저 검증 전용 fixture 응답기다.
 * 운영 route의 오류 경계가 운영 탭과 위 머리를 남기는지만 보려는 것이라 성공 응답은 만들지 않는다. 제품 코드는 import하지 않는다.
 */
import {
  operatorAccountSeatV1Operations,
  operatorContactSettingV1Operations,
  operatorCustomerV1Operations,
  operatorTaskV1Operations
} from '@eatbid/contracts/api/v1/operator';

const CUSTOMER_PATTERN = new RegExp(
  `^${operatorCustomerV1Operations.getOperatorCustomer.openApiPath.replace('{workspaceId}', '[^/]+')}$`
);
const FAILING_PATHS: readonly string[] = [
  operatorTaskV1Operations.listOperatorTasks.openApiPath,
  operatorCustomerV1Operations.listOperatorCustomers.openApiPath,
  operatorAccountSeatV1Operations.listOperatorSeats.openApiPath,
  operatorContactSettingV1Operations.getOperatorContactSetting.openApiPath
];

/** 403·404는 화면이 값으로 받는 예상된 실패라 오류 경계까지 가지 않는다. 예상 밖 실패인 503만 낸다. */
export function operatorAdminFailureResponse(request: Request): Response | undefined {
  const { pathname } = new URL(request.url);
  if (!FAILING_PATHS.includes(pathname) && !CUSTOMER_PATTERN.test(pathname)) return undefined;
  return new Response(null, { status: 503 });
}
