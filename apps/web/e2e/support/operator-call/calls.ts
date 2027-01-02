/**
 * @module 책임: 통화의 시작, 나가기, 결과 저장을 상태(`state.ts`)에서 재현하는 브라우저 검증 전용 fixture 응답기다(#1693). 결과에 따라 목록에서 빼고 번호를
 * 지우고 전화하지 않을 업체로 표시하는 규칙은 서버의 `call-rules.ts`와 같다.
 */
import {
  operatorFirmCallV1Operations,
  type OperatorCallStartOutcome,
  type OperatorFirmCall,
  type OperatorFirmPhoneEntry
} from '@eatbid/contracts/api/v1/operator';

import {
  NOW,
  callFirmOf,
  callOwner,
  change,
  currentOrder,
  factsOf,
  holdFor,
  isDeclined,
  openCalls,
  phoneOf,
  setOrder,
  takeCallId,
  tick
} from './state';

const calls = operatorFirmCallV1Operations;

/** 경로에서 통화 번호를 뺀다. 이 operation의 경로가 아니면 null이다. */
function callIn(pathname: string, { openApiPath }: { readonly openApiPath: string }) {
  const [head, tail] = openApiPath.split('{callId}') as [string, string];
  if (!pathname.startsWith(head) || !pathname.endsWith(tail)) return null;
  const id = pathname.slice(head.length, pathname.length - tail.length);
  return /^\d+$/u.test(id) ? id : null;
}

function startOutcome(id: string, me: string, seatConfirmed: boolean): OperatorCallStartOutcome {
  const { openCall, holder } = factsOf(id);
  if (openCall?.principalId === me) return { kind: 'started', callId: openCall.callId };
  if (openCall !== null) return { kind: 'on-call', principalId: openCall.principalId };
  if (isDeclined(id)) return { kind: 'declined' };
  if (holder !== null && holder.principalId !== me) return { kind: 'held-by-other', ...holder };
  if (phoneOf(id) === null) return { kind: 'no-phone' };
  const customers = callFirmOf(id).seatCustomers;
  if (customers.length > 0 && !seatConfirmed && !currentOrder().includes(id))
    return { kind: 'seat-taken', customers };
  for (const [firm, call] of openCalls(me)) end(firm, call.callId, null);
  const callId = takeCallId();
  change(id, { openCall: { callId, principalId: me, startedAt: tick() } });
  holdFor(id, me);
  if (!currentOrder().includes(id)) setOrder([...currentOrder(), id]);
  return { kind: 'started', callId };
}

function end(
  firm: string,
  callId: string,
  result: OperatorFirmCall['result'],
  details: Pick<OperatorFirmCall, 'difficulties' | 'noteId'> = { difficulties: [], noteId: null }
) {
  const { openCall, calls: ended } = factsOf(firm);
  const call = {
    callId,
    principalId: openCall?.principalId ?? '',
    startedAt: openCall?.startedAt ?? NOW,
    endedAt: NOW,
    result,
    ...details
  };
  change(firm, { openCall: null, calls: [call, ...ended] });
}

/** 거절한 업체는 번호를 모두 지운다. 틀린 번호는 통화를 시작할 때 있던 번호만 지우고, 통화하는 사이 바꾼 번호는 남긴다. */
function phonesAfter(
  result: OperatorFirmCall['result'],
  { phones, openCall, calls: ended }: ReturnType<typeof factsOf>,
  callId: string
): OperatorFirmPhoneEntry[] {
  if (result !== 'refused' && result !== 'wrong-number') return phones;
  const startedAt =
    openCall?.startedAt ?? ended.find((call) => call.callId === callId)?.startedAt ?? NOW;
  const dialled = phones.find((entry) => entry.state === 'saved' && entry.chosen);
  return phones.map((entry) => {
    if (entry.state !== 'saved') return entry;
    const wrong =
      dialled?.state === 'saved' &&
      entry.phoneNumber === dialled.phoneNumber &&
      Date.parse(dialled.updatedAt) <= Date.parse(startedAt);
    return result === 'refused' || wrong
      ? { state: 'cleared', source: entry.source, reason: result, updatedAt: tick() }
      : entry;
  });
}

async function recordResponse(request: Request, callId: string, me: string): Promise<Response> {
  const command = calls.recordOperatorCallResult.bodySchema.parse(await request.json());
  const firm = callOwner(callId);
  if (firm === null) return new Response(null, { status: 404 });
  const before = factsOf(firm);
  const recorded = before.calls.find((call) => call.callId === callId)?.result ?? null;
  if (recorded !== null) return Response.json({ kind: 'already-recorded', result: recorded });
  const nextContactOn = command.result === 'refused' ? null : command.nextContactOn;
  if (isDeclined(firm) && nextContactOn !== null) return Response.json({ kind: 'declined' });
  const noteId = command.memo === null ? null : String(600 + before.notes.length);
  change(firm, { calls: before.calls.filter((call) => call.callId !== callId) });
  end(firm, callId, command.result, { difficulties: command.difficulties, noteId });
  change(firm, {
    nextContactOn,
    lastContact: { kind: 'call', result: command.result, at: NOW, principalId: me },
    ...(noteId !== null && {
      notes: [
        {
          noteId,
          channel: 'phone',
          body: command.memo ?? '',
          writtenAt: NOW,
          writtenByPrincipalId: me,
          followUp: { changed: true, nextContactOn }
        },
        ...before.notes
      ]
    }),
    phones: phonesAfter(command.result, before, callId),
    ...(command.result === 'refused' && {
      changes: [
        {
          declined: true,
          reason: '전화 거절',
          changedAt: NOW,
          changedByPrincipalId: me
        },
        ...before.changes
      ]
    })
  });
  if (['record-sent', 'not-interested', 'refused'].includes(command.result)) {
    setOrder(currentOrder().filter((id) => id !== firm));
    change(firm, { holder: null });
  }
  return Response.json({ kind: 'recorded' });
}

/** `firmOfStart`는 통화 시작 경로의 업체 번호다. 그 경로가 아니면 null이다. */
export async function callResponse(
  request: Request,
  me: string,
  firmOfStart: string | null
): Promise<Response | undefined> {
  const { pathname } = new URL(request.url);
  if (firmOfStart !== null) {
    const { seatConfirmed } = calls.startOperatorCall.bodySchema.parse(await request.json());
    return Response.json(startOutcome(firmOfStart, me, seatConfirmed));
  }
  const left = callIn(pathname, calls.leaveOperatorCall);
  if (left !== null) {
    const firm = callOwner(left);
    if (firm !== null && factsOf(firm).openCall?.callId === left) end(firm, left, null);
    return Response.json({ kind: 'left' });
  }
  const recorded = callIn(pathname, calls.recordOperatorCallResult);
  return recorded === null ? undefined : recordResponse(request, recorded, me);
}
