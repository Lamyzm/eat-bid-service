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

interface HeadSearchGateProps {
  readonly menu: readonly HeadSearchMenuGroup[];
  readonly operator: HeadSearchMenuGroup;
}

/** 업체 찾기 화면이 닫힌 배포에서는 `화면 바로 가기`에도 그 줄을 두지 않는다 — 없는 화면으로 가는 줄을 만들지 않는다(#1005). */
function openMenu(menu: readonly HeadSearchMenuGroup[], firms: boolean) {
  return firms ? menu : menu.filter((group) => group.items.every((item) => item.url !== '/firms'));
}

/**
 * 세션·사업장을 못 읽었거나 옛 server라 표시가 없으면 운영 묶음과 내 사업장 줄을 빼고 그린다 — 늦게 나타나는 편이 잘못 보이는 것보다 낫다
 * (`OperatorGate`와 같은 판정). 두 조회는 요청 범위 memo라 계정 자리·화면과 렌더 한 번에 한 번이다.
 */
async function GatedSearch({ menu, operator }: HeadSearchGateProps) {
  await connection();
  // 이용권과 상관없이 찾기 칸이 열린다(2026-12-19 사장님 결정, #1157) — 메뉴가 모두 열리므로 찾은 학교·공고도 열린 화면으로 이어진다.
  const [session, businesses] = await Promise.all([
    getCurrentSessionFromServer(),
    listMyBusinessesFromServer()
  ]);
  const isOperator =
    session.kind === 'session' &&
    session.response.state === 'active' &&
    session.response.operator === true;
  // 플래그는 `connection()` 뒤라 요청마다 읽힌다 — 배포 설정만 바꿔 업체 묶음을 열고 닫는다. Suspense 대체 칸은 닫힌 칸이다.
  const firms = firmPagesOpen();
  const open = openMenu(menu, firms);
  return renderHeadSearch({
    menu: isOperator ? [...open, operator] : open,
    firms,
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
    <Suspense fallback={renderHeadSearch({ menu: openMenu(props.menu, false), businesses: [] })}>
      <GatedSearch {...props} />
    </Suspense>
  );
}
