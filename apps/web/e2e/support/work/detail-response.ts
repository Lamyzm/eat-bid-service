/**
 * @module 책임: 넣을 공고 목록의 공고를 눌러 연 상세가 읽는 조회에 답한다. 공고 상세 시험의 개찰 전 표본을 빌려 학교·마감·기초금액·품목만 그 공고의 것으로 바꾼다.
 * 제품 코드는 import하지 않는다.
 */
import { auctionBoardResponse } from '../auction-board/responses';
import { BEFORE_ID, BOARD_SCHOOL } from '../auction-board/world';
import { HOME_SESSION_COOKIE_PREFIX } from '../home/account';
import { SESSION_COOKIE_NAME } from '../session-fixture';
import type { WorkAccount } from './account';
import type { WorkNotice } from './notices';

interface Money {
  readonly amount: string;
}
interface Sample {
  readonly amount?: Money;
  readonly rate?: { readonly value: string };
  readonly baseRelativeRate?: { readonly value: string };
}

/** 표본의 금액을 이 공고의 기초금액에 같은 비율을 곱한 값으로 바꾼다. 비율과 금액이 어긋나 보이지 않게 한다. */
function rebased(base: number) {
  return (_key: string, value: unknown): unknown => {
    if (typeof value !== 'object' || value === null) return value;
    const { amount, rate, baseRelativeRate } = value as Sample;
    const percent = (rate ?? baseRelativeRate)?.value;
    if (typeof amount !== 'object' || percent === undefined) return value;
    const won = Math.ceil((base * Number(percent)) / 100);
    return { ...value, amount: { ...amount, amount: `${won}.00` } };
  };
}

/**
 * 상세가 이 공고를 묻는 조회다. 학교 기록과 지역 자료는 표본의 것을 그대로 쓴다. 공고 번호가 없는 요청에는 목록을 만들지 않는다. 공고 1,100건을 만드는 데 0.1초가 걸려
 * 이 계정의 다른 화면까지 느려진다.
 */
function askedNotice(url: URL, notices: () => readonly WorkNotice[]): WorkNotice | undefined {
  const asked = [
    /\/auctions\/(\d+)(?:\/outcome)?$/.exec(url.pathname)?.[1],
    ...url.searchParams.getAll('ids'),
    ...url.searchParams.getAll('auctionId')
  ];
  if (asked.every((id) => id === undefined)) return undefined;
  return notices().find(({ wire }) => asked.includes(wire.auctionAttemptId));
}

export async function workDetailResponse(
  request: Request,
  { count, scene }: WorkAccount,
  notices: () => readonly WorkNotice[]
): Promise<Response | undefined> {
  const url = new URL(request.url);
  const notice = askedNotice(url, notices);
  const id = notice?.wire.auctionAttemptId ?? BEFORE_ID;
  const tail = scene === 'nopass' ? '-nopass' : '';
  const sample = await auctionBoardResponse(
    new Request(url.href.replaceAll(id, BEFORE_ID), {
      headers: { cookie: `${SESSION_COOKIE_NAME}=${HOME_SESSION_COOKIE_PREFIX}${count}${tail}` }
    })
  );
  if (sample === undefined || notice === undefined) return sample;
  const { wire, items } = notice;
  const text = (await sample.text())
    .replaceAll(BEFORE_ID, id)
    .replaceAll(BOARD_SCHOOL, wire.organization?.label ?? '학교 모름');
  const body = JSON.parse(text, rebased(Number(wire.baseAmount?.amount ?? 0))) as Record<
    string,
    object
  >;
  if (!('identity' in body)) return Response.json(body);
  return Response.json({
    ...body,
    identity: {
      ...body.identity,
      externalBidId: wire.externalBidId,
      title: wire.title,
      displayBidNumber: wire.displayBidNo
    },
    schedule: {
      ...body.schedule,
      deadlineAt: wire.closesAt,
      openedAt: wire.opensAt ?? wire.closesAt
    },
    pricing: { ...body.pricing, baseAmount: wire.baseAmount },
    terms: { ...body.terms, floorRate: wire.floorRate },
    classification: { itemLabel: items.length === 0 ? null : items.join(',') }
  });
}
