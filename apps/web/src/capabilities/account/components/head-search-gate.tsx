/**
 * @module 책임: 위 머리 찾기 칸에 세션이 답하는 두 가지 — 운영자면 운영 묶음, 계정의 사업장 목록 — 와 요청 시점의 업체 화면 플래그(#1005)를
 * 붙여 넣는다(#1019). 묶음의 모양은 shell이,
 * 찾기 칸은 head-search가, 운영자인지·어느 사업장인지는 세션을 읽는 이 문이 소유한다.
 */
import { connection } from 'next/server';
import { Suspense } from 'react';

import { getCurrentSessionFromServer, listMyBusinessesFromServer } from '@/api/account/server';
import { renderHeadSearch, type HeadSearchMenuGroup } from '@/capabilities/head-search';
import { firmPagesOpen } from '@/shared/lib/firm-pages';

import { readOnlyAccountDoor } from '../utils/pass-door.server';

interface HeadSearchGateProps {
  readonly menu: readonly HeadSearchMenuGroup[];
  readonly operator: HeadSearchMenuGroup;
}

/**
 * 세션·사업장을 못 읽었거나 옛 server라 표시가 없으면 운영 묶음과 내 사업장 줄을 빼고 그린다 — 늦게 나타나는 편이 잘못 보이는 것보다 낫다
 * (`OperatorGate`와 같은 판정). 두 조회는 요청 범위 memo라 계정 자리·화면과 렌더 한 번에 한 번이다.
 */
async function GatedSearch({ menu, operator }: HeadSearchGateProps) {
  await connection();
  const [session, businesses, onlyAccount] = await Promise.all([
    getCurrentSessionFromServer(),
    listMyBusinessesFromServer(),
    readOnlyAccountDoor()
  ]);
  // 이용권이 없는 계정은 `내 계정`만 열리므로 찾을 곳이 없다(ADR 0089 사용자 결정 F). 칸을 남기면 찾은 학교·공고가 닫힌 문으로 이어진다.
  // 대기 칸(메뉴만 든 찾기)이 먼저 그려진 자리를 그대로 비워 둔다 — 칸을 걷으면 오른쪽 계정 자리가 밀린다(CLS). 보이지도 눌리지도 않는다.
  if (onlyAccount) {
    return (
      <div aria-hidden inert className='invisible'>
        {renderHeadSearch({ menu, businesses: [] })}
      </div>
    );
  }
  const isOperator =
    session.kind === 'session' &&
    session.response.state === 'active' &&
    session.response.operator === true;
  return renderHeadSearch({
    menu: isOperator ? [...menu, operator] : menu,
    // 플래그는 `connection()` 뒤라 요청마다 읽힌다 — 배포 설정만 바꿔 업체 묶음을 열고 닫는다. Suspense 대체 칸은 닫힌 칸이다.
    firms: firmPagesOpen(),
    businesses:
      businesses.kind === 'businesses'
        ? businesses.response.businesses.map((business, index) => ({
            businessId: business.businessId,
            name: business.supplierLabel ?? `사업장 ${index + 1}`
          }))
        : []
  });
}

/** 세션을 읽는 자리를 Suspense 안에 가두어 위 머리의 static 부분을 dynamic 경계로 끌어들이지 않는다(ADR 0028 2항). 그동안은 메뉴만 든 칸이다. */
export function HeadSearchGate(props: HeadSearchGateProps) {
  return (
    <Suspense fallback={renderHeadSearch({ menu: props.menu, businesses: [] })}>
      <GatedSearch {...props} />
    </Suspense>
  );
}
