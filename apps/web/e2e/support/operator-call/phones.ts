/**
 * @module 책임: 업체 전화번호를 출처마다 적고, 지우고, 전화에 쓸 번호를 고르는 operation을 상태(`state.ts`)에서 재현하는 브라우저 검증 전용 fixture 응답기다(#1685).
 * 지운 칸을 남기고 대신 쓸 번호를 고르지 않는 규칙은 서버의 `manage-firm-phones.ts`와 같다.
 */
import {
  operatorFirmPhoneV1Operations,
  type OperatorFirmPhoneEntry
} from '@eatbid/contracts/api/v1/operator';

import { TODAY, change, factsOf, tick } from './state';

const phones = operatorFirmPhoneV1Operations;
const KINDS = phones.removeOperatorFirmPhone.pathSchema.shape.source;
type Kind = OperatorFirmPhoneEntry['source']['kind'];

function respond(id: string): Response {
  const entries = [...factsOf(id).phones].sort(
    (one, other) =>
      KINDS.options.indexOf(one.source.kind) - KINDS.options.indexOf(other.source.kind)
  );
  return Response.json(
    phones.getOperatorFirmPhones.successResponses[200].schema.parse({
      supplierPartyId: id,
      phones: entries
    })
  );
}

const put = (id: string, entry: OperatorFirmPhoneEntry) =>
  change(id, {
    phones: [...factsOf(id).phones.filter(({ source }) => source.kind !== entry.source.kind), entry]
  });

function choose(id: string, kind: Kind): void {
  const entries = factsOf(id).phones;
  if (!entries.some(({ source, state }) => source.kind === kind && state === 'saved')) return;
  change(id, {
    phones: entries.map((entry) =>
      entry.state === 'saved' ? { ...entry, chosen: entry.source.kind === kind } : entry
    )
  });
}

export async function firmPhonesResponse(
  request: Request,
  { pathname, searchParams }: URL
): Promise<Response | undefined> {
  const found = /\/firms\/(\d+)\/(phones|chosen-phone)(?:\/([a-z-]+))?$/u.exec(pathname);
  if (found === null) return undefined;
  const [, id, of, sourceInPath] = found as unknown as [string, string, string, string?];
  if (request.method === 'GET') return respond(id);
  const entryOf = (kind: Kind) => factsOf(id).phones.find(({ source }) => source.kind === kind);
  // 서버처럼 화면이 보던 칸이 지금 칸이 아니면 쓰지 않고 지금 칸을 돌려준다.
  const unchanged = (kind: Kind) =>
    searchParams.get('seen') === (entryOf(kind)?.updatedAt ?? 'none');
  if (of === 'chosen-phone') {
    const { source } = phones.chooseOperatorFirmPhone.bodySchema.parse(await request.json());
    if (unchanged(source)) choose(id, source);
    return respond(id);
  }
  if (request.method === 'DELETE') {
    const kind = KINDS.parse(sourceInPath);
    if (!unchanged(kind)) return respond(id);
    // 공개 자료가 적은 칸은 다시 들어오지 않게 지운 자리를 남긴다.
    if (kind === 'procurement-registry' || kind === 'food-sales-permit')
      put(id, { state: 'cleared', source: { kind }, reason: 'removed', updatedAt: tick() });
    else change(id, { phones: factsOf(id).phones.filter(({ source }) => source.kind !== kind) });
    return respond(id);
  }
  const { phoneNumber, source } = phones.saveOperatorFirmPhone.bodySchema.parse(
    await request.json()
  );
  if (unchanged(source.kind)) {
    const none = !factsOf(id).phones.some((entry) => entry.state === 'saved' && entry.chosen);
    const before = entryOf(source.kind);
    const chosen = none || (before?.state === 'saved' && before.chosen);
    const updatedAt = tick();
    put(id, { state: 'saved', source, phoneNumber, confirmedOn: TODAY, chosen, updatedAt });
  }
  return respond(id);
}
