/**
 * @module 책임: 공고 상세 시험의 계정 장면을 쿠키 꼬리에서 읽는다. `fixture-home-<사업장 수>-nopass`는 이용권이 없는 계정, `-unlinked`는 크롬 확장을 연결하지
 * 않은 계정, `-yet`는 개찰 전 공고에 첫 두 사업장이 아직 넣지 않았고 둘째 사업장의 값을 아직 계산하지 않은 계정이다. `-partial`은
 * 개찰 전 공고에서 둘째 사업장만 eatbid 값을 받지 않는 계정, `-same`은 개찰 전 공고에서 모든 사업장의 값이 같은 계정, `-unseen`은 개찰된 공고의 값을 마감 전에 본 적이 없는 계정이다. `-mixed`의 뜻은 `value-source.ts`가 정한다. 제품 코드는 import하지 않는다.
 */
import { myReadinessV1Operations } from '@eatbid/contracts/api/v1/me';

import { homeAccountOf } from '../home/account';
import { businessesFor } from '../my-businesses-fixture';
import { kstAt, minutesFromNow } from './world';

export function hasTail(request: Request, tail: string): boolean {
  return homeAccountOf(request)?.key.endsWith(`-${tail}`) ?? false;
}

export function hasPass(request: Request): boolean {
  return !hasTail(request, 'nopass');
}

/** 넣은 값은 확장으로만 들어온다. */
export function isLinked(request: Request): boolean {
  return !hasTail(request, 'unlinked');
}

/** 개찰 전 공고에 이 사업장이 이미 넣었나. */
export function hasEntered(request: Request, index: number): boolean {
  return isLinked(request) && !(index < 2 && hasTail(request, 'yet'));
}

/** 개찰 전 공고에 이 사업장의 값이 있나. */
export function isComputed(request: Request, index: number): boolean {
  return !(index === 1 && hasTail(request, 'yet'));
}

/** 개찰 전 공고에 이 사업장의 값을 내나. */
export function isOffered(request: Request, index: number): boolean {
  return !(index === 1 && hasTail(request, 'partial'));
}

/** 개찰된 공고의 값을 마감 전에 본 적이 있나. */
export function hasSeen(request: Request): boolean {
  return !hasTail(request, 'unseen');
}

/** 개찰 전 공고에서 모든 사업장의 값이 같나. 다른 계정은 사업장마다 값이 다르다. */
export function hasSameValue(request: Request): boolean {
  return hasTail(request, 'same');
}

export function readinessResponse(request: Request): Response | undefined {
  if (homeAccountOf(request) === undefined) return undefined;
  const { schema } = myReadinessV1Operations.getMyReadiness.successResponses[200];
  return Response.json(
    schema.parse({
      businesses: businessesFor(request).businesses.map(({ businessId }) => ({
        businessId,
        firstEatObservedAt: isLinked(request) ? minutesFromNow(-4_000) : null
      })),
      pass: hasPass(request)
        ? { state: 'active', expiresOn: kstAt(40).slice(0, 10), endingSoon: false }
        : { state: 'none' }
    })
  );
}
