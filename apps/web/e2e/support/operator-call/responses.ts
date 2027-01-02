/**
 * @module 책임: 운영자가 업체와의 통화를 기록하는 operation(목록, 담기·빼기, 차례, 맡기, 통화 재료)과 업체 한 곳의 운영 판·연락 기록을 상태(`state.ts`)에서
 * 재현하는 브라우저 검증 전용 fixture 응답기다(#1689). 제품 코드는 import하지 않는다.
 */
import {
  operatorFirmCallV1Operations,
  operatorFirmSalesV1Operations,
  operatorNoteV1Operations,
  operatorSharedCustomerV1Operations,
  type OperatorCallListAddOutcome
} from '@eatbid/contracts/api/v1/operator';

import { OTHER_CALLER_SESSION_COOKIE_VALUE } from '../operator-firm-list-fixture';
import { SESSION_COOKIE_NAME } from '../session-fixture';
import { callResponse } from './calls';
import { callScriptResponse } from './script';
import {
  AREAS,
  ME,
  NOW,
  OTHER,
  PERIOD,
  TODAY,
  callFirmOf,
  change,
  contactedFirms,
  currentOrder,
  factsOf,
  firmOf,
  holdFor,
  isDeclined,
  isKnownFirm,
  listedOf,
  setOrder
} from './state';

const calls = operatorFirmCallV1Operations;
const sales = operatorFirmSalesV1Operations;
const notes = operatorNoteV1Operations;
const shared = operatorSharedCustomerV1Operations.listOperatorFirmSharedCustomers;

/** 경로에서 업체 번호를 뺀다. 이 operation의 경로가 아니면 null이다. */
function firmIn(pathname: string, { openApiPath }: { readonly openApiPath: string }) {
  const [head, tail] = openApiPath.split('{supplierPartyId}') as [string, string];
  if (!pathname.startsWith(head) || !pathname.endsWith(tail)) return null;
  const id = pathname.slice(head.length, pathname.length - tail.length);
  return /^\d+$/u.test(id) ? id : null;
}

const meOf = (request: Request) =>
  (request.headers.get('cookie') ?? '').includes(
    `${SESSION_COOKIE_NAME}=${OTHER_CALLER_SESSION_COOKIE_VALUE}`
  )
    ? OTHER
    : ME;

const sharedParts = (me: string) => ({
  asOf: NOW,
  today: TODAY,
  me,
  callers: [
    { principalId: ME, name: '담당자 1' },
    { principalId: OTHER, name: '담당자 2' }
  ],
  period: PERIOD,
  areas: AREAS
});

function notFound(): Response {
  return Response.json(
    {
      type: 'https://eatbid.local/problems/not-found',
      title: 'Not Found',
      status: 404,
      code: 'NOT_FOUND',
      requestId: 'fixture-firm-not-found'
    },
    { status: 404, headers: { 'content-type': 'application/problem+json' } }
  );
}

// 목록 요청에는 추천이 나오는 공고 수를 달라는 칸이 없어, 서버가 그 수를 빼고 보낸다.
function callFirmOnListOf(id: string) {
  const firm = callFirmOf(id);
  if (firm.listed === null) return firm;
  const { recommendableBids: _recommendableBids, ...listed } = firm.listed;
  return { ...firm, listed };
}

export function callListOf(me: string) {
  return calls.getOperatorCallList.successResponses[200].schema.parse({
    ...sharedParts(me),
    firms: currentOrder().map(callFirmOnListOf),
    contactedFirms: contactedFirms()
  });
}

function sheetOf(id: string, me: string) {
  const order = currentOrder();
  const at = order.indexOf(id) + 1;
  return calls.getOperatorCallSheet.successResponses[200].schema.parse({
    ...sharedParts(me),
    firm: callFirmOf(id),
    place: at === 0 ? null : { at, of: order.length },
    calls: factsOf(id).calls,
    closestNextRank:
      (listedOf(id)?.nextRankCount ?? 0) === 0
        ? null
        : {
            auctionAttemptId: '9301',
            openedOn: '2026-11-12',
            organizationLabel: '예시초등학교',
            gapAmount: { amount: '3200.00', currency: 'KRW' }
          }
  });
}

function addOutcome(id: string, seatConfirmed: boolean): OperatorCallListAddOutcome {
  if (isDeclined(id)) return { kind: 'declined' };
  const customers = callFirmOf(id).seatCustomers;
  if (customers.length > 0 && !seatConfirmed) return { kind: 'seat-taken', customers };
  if (!currentOrder().includes(id)) setOrder([...currentOrder(), id]);
  return { kind: 'added' };
}

const panelOf = (id: string) =>
  sales.getOperatorFirm.successResponses[200].schema.parse({
    asOf: NOW,
    firm: firmOf(id),
    region:
      AREAS.find(({ codeValueId }) => codeValueId === listedOf(id)?.mainAreaCodeValueId)?.label ??
      null,
    ourCustomers: [],
    ourCustomerCount: 0,
    decline: { changes: factsOf(id).changes },
    phone: phoneOf(id),
    valueCheckReason: null
  });

function phoneOf(id: string) {
  const { phone } = factsOf(id);
  return phone && { phoneNumber: phone.phoneNumber, updatedAt: phone.updatedAt };
}

const notesOf = (id: string) =>
  notes.listOperatorFirmNotes.successResponses[200].schema.parse({
    items: factsOf(id).notes,
    retracted: [],
    nextContactOn: factsOf(id).nextContactOn,
    today: TODAY,
    asOf: NOW
  });

/** 같은 공고에 넣은 고객이 있는 업체다. */
const SHARED_FIRM = '5503';

/** 첫 두 고객은 같은 사업자번호를 등록했다. 화면은 한 곳으로 보인다. */
const counterpartsOf = (id: string, ownAttemptCount: number) =>
  id !== SHARED_FIRM
    ? []
    : [
        {
          workspaceId: '61',
          number: '9000010061',
          label: '보기유통',
          standing: 'active',
          shared: 41
        },
        { workspaceId: '62', number: '9000010061', label: '보기유통', standing: 'new', shared: 41 },
        {
          workspaceId: '63',
          number: '9000010076',
          label: '예시푸드',
          standing: 'ended',
          shared: 12
        }
      ].map(({ workspaceId, number, label, standing, shared }) => ({
        customer: {
          workspaceId,
          name: { kind: 'business', label, otherBusinessCount: 0 },
          standing
        },
        registeredBusinessId: `${workspaceId}1`,
        businessNumber: number,
        label,
        sharedCount: shared,
        ownAttemptCount,
        counterpartAttemptCount: 60,
        ownBasis: 'bids',
        counterpartBasis: 'bids',
        lastSharedOn: '2026-12-08'
      }));

const sharedOf = (id: string) => ({
  asOf: NOW,
  window: { fromMonth: '2026-01', throughMonth: '2026-12' },
  firm: {
    supplierPartyId: id,
    basis: 'bids',
    attemptCount: listedOf(id)?.bidCount ?? 0,
    counterparts: counterpartsOf(id, listedOf(id)?.bidCount ?? 0),
    counterpartCount: id === SHARED_FIRM ? 2 : 0,
    uncountableCounterparts: [],
    uncountableCount: 0
  }
});

/** 업체 한 곳의 운영 판, 번호, 표시, 연락 기록이다. */
async function firmPanelResponse(request: Request, pathname: string) {
  const { method } = request;
  const noted = firmIn(pathname, notes.listOperatorFirmNotes);
  if (noted !== null) {
    if (method === 'POST') {
      const command = notes.addOperatorFirmNote.bodySchema.parse(await request.json());
      const before = factsOf(noted);
      const on = command.followUp.kind === 'set' ? command.followUp.on : null;
      const followUp =
        command.followUp.kind === 'keep'
          ? { changed: false as const }
          : { changed: true as const, nextContactOn: on };
      change(noted, {
        nextContactOn: followUp.changed ? on : before.nextContactOn,
        lastContact:
          command.channel === 'memo'
            ? before.lastContact
            : { kind: 'note', channel: command.channel, at: NOW, principalId: meOf(request) },
        notes: [
          {
            noteId: String(600 + before.notes.length),
            channel: command.channel,
            body: command.body,
            writtenAt: NOW,
            writtenByPrincipalId: meOf(request),
            followUp
          },
          ...before.notes
        ]
      });
    }
    return Response.json(notesOf(noted));
  }
  const withShared = firmIn(pathname, shared);
  if (withShared !== null)
    return Response.json(shared.successResponses[200].schema.parse(sharedOf(withShared)));
  const marked = firmIn(pathname, sales.setOperatorFirmDecline);
  if (marked !== null) {
    const command = sales.setOperatorFirmDecline.bodySchema.parse(await request.json());
    const by = { changedAt: NOW, changedByPrincipalId: meOf(request) };
    change(marked, {
      changes: [{ ...command, ...by }, ...factsOf(marked).changes],
      ...(command.declined && { nextContactOn: null, holder: null })
    });
    // 서버처럼 표시한 업체를 전화할 곳에서도 뺀다.
    if (command.declined) setOrder(currentOrder().filter((id) => id !== marked));
    return Response.json(panelOf(marked));
  }
  const phoned = firmIn(pathname, sales.setOperatorFirmPhone);
  if (phoned !== null) {
    // 서버처럼 화면이 보던 번호가 지금 번호가 아니면 쓰지 않고 지금 판을 돌려준다.
    const seen = new URL(request.url).searchParams.get('seen');
    if (seen !== null && seen !== (factsOf(phoned).phone?.updatedAt ?? 'none'))
      return Response.json(panelOf(phoned));
    if (method === 'DELETE') change(phoned, { phone: null });
    else {
      const command = sales.setOperatorFirmPhone.bodySchema.parse(await request.json());
      change(phoned, {
        phone: {
          phoneNumber: command.phoneNumber,
          source: command.source ?? null,
          confirmedOn: TODAY,
          updatedAt: NOW
        }
      });
    }
    return Response.json(panelOf(phoned));
  }
  const read = firmIn(pathname, sales.getOperatorFirm);
  if (read === null || method !== 'GET') return undefined;
  return isKnownFirm(read) ? Response.json(panelOf(read)) : notFound();
}

export async function operatorCallResponse(request: Request): Promise<Response | undefined> {
  const { pathname } = new URL(request.url);
  const { method } = request;
  const me = meOf(request);
  if (pathname === calls.getOperatorCallList.openApiPath && method === 'GET')
    return Response.json(callListOf(me));
  if (pathname === calls.setOperatorCallListOrder.openApiPath && method === 'PUT') {
    const { supplierPartyIds } = calls.setOperatorCallListOrder.bodySchema.parse(
      await request.json()
    );
    const same =
      supplierPartyIds.length === currentOrder().length &&
      supplierPartyIds.every((id) => currentOrder().includes(id));
    if (same) setOrder(supplierPartyIds);
    return Response.json({ kind: same ? 'saved' : 'list-changed' });
  }
  const listed = firmIn(pathname, calls.addOperatorCallListFirm);
  if (listed !== null && method === 'POST') {
    const { seatConfirmed } = calls.addOperatorCallListFirm.bodySchema.parse(await request.json());
    return Response.json(addOutcome(listed, seatConfirmed));
  }
  if (listed !== null && method === 'DELETE') {
    const open = factsOf(listed).openCall;
    if (open !== null) return Response.json({ kind: 'on-call', principalId: open.principalId });
    setOrder(currentOrder().filter((id) => id !== listed));
    change(listed, { holder: null });
    return Response.json({ kind: 'removed' });
  }
  const held = firmIn(pathname, calls.holdOperatorFirm);
  if (held !== null) {
    const open = factsOf(held).openCall;
    if (open !== null && open.principalId !== me)
      return Response.json({ kind: 'on-call', principalId: open.principalId });
    if (isDeclined(held)) return Response.json({ kind: 'declined' });
    holdFor(held, me);
    return Response.json({ kind: 'held' });
  }
  const sheet = firmIn(pathname, calls.getOperatorCallSheet);
  if (sheet !== null && method === 'GET')
    return isKnownFirm(sheet) ? Response.json(sheetOf(sheet, me)) : notFound();
  const started = method === 'POST' ? firmIn(pathname, calls.startOperatorCall) : null;
  return (
    (await callResponse(request, me, started)) ??
    (await callScriptResponse(request, me)) ??
    (await firmPanelResponse(request, pathname))
  );
}
