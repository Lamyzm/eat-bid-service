/**
 * @module 책임: 운영자가 만들고 끄는 투찰 기록 링크와, 그 링크를 로그인 없이 여는 기록 한 장을 함께 재현하는 브라우저 검증 전용 fixture 응답기다(ADR 0163).
 * 한 링크의 상태를 두 operation이 같이 읽어야 운영자가 끈 링크가 받은 사람에게도 열리지 않는다.
 */
import { firmRecordV1Operations } from '@eatbid/contracts/api/v1/firm-records';
import { operatorFirmRecordLinkV1Operations } from '@eatbid/contracts/api/v1/operator';

import { firmRecordOf } from '../firm-record-sample';
import { firmOf, listedOf } from './state';

const link = operatorFirmRecordLinkV1Operations.getOperatorFirmRecordLink;
const issue = operatorFirmRecordLinkV1Operations.issueOperatorFirmRecordLink;
const record = firmRecordV1Operations.getFirmRecord;

const OPENS_THROUGH = '2027-03-30';

/** 기한이 지난 링크다. 서버는 없는 링크와 같은 답을 준다. */
export const EXPIRED_RECORD_TOKEN = 'x'.repeat(26);

let tokens: ReadonlyMap<string, string> = new Map();
let issued = 0;

/** 되돌려도 만든 차례는 이어진다. 앞 시험의 주소가 새 링크를 가리키지 않는다. */
export function resetRecordLinks(): void {
  tokens = new Map();
}

function nextToken(): string {
  issued += 1;
  const tail = [...String(issued).padStart(3, '0')].map((digit) => 'abcdefghij'[Number(digit)]);
  return `samplerecabcdefghjkmnpq${tail.join('')}`.replace(/[lo]/gu, 'x').slice(0, 26);
}

/** 넣은 공고가 있는 업체만 기록이 있다. */
const hasRecord = (id: string) => (listedOf(id)?.bidCount ?? 0) > 0;

const linkOf = (id: string) => {
  const token = tokens.get(id);
  return token === undefined ? null : { token, opensThroughKst: OPENS_THROUGH };
};

function operatorResponse(request: Request, id: string): Response {
  if (request.method === 'PUT') {
    if (!hasRecord(id)) return Response.json({ kind: 'no-record' });
    if (!tokens.has(id)) tokens = new Map(tokens).set(id, nextToken());
    return Response.json(
      issue.successResponses[200].schema.parse({ kind: 'issued', link: linkOf(id) })
    );
  }
  if (request.method === 'DELETE') tokens = new Map([...tokens].filter(([firm]) => firm !== id));
  return Response.json(
    link.successResponses[200].schema.parse({
      supplierPartyId: id,
      hasRecord: hasRecord(id),
      link: linkOf(id)
    })
  );
}

function recordResponse(token: string): Response {
  const firm = [...tokens].find(([, opened]) => opened === token)?.[0];
  if (firm !== undefined)
    return Response.json(
      record.successResponses[200].schema.parse(firmRecordOf(firmOf(firm).supplierLabel))
    );
  return Response.json(
    {
      type: 'https://eatbid.local/problems/not-found',
      title: 'Not Found',
      status: 404,
      code: 'NOT_FOUND',
      requestId: 'fixture-record-closed'
    },
    { status: 404, headers: { 'content-type': 'application/problem+json' } }
  );
}

const inPath = (pathname: string, openApiPath: string, parameter: string) => {
  const [head, tail] = openApiPath.split(`{${parameter}}`) as [string, string];
  return pathname.startsWith(head) && pathname.endsWith(tail)
    ? pathname.slice(head.length, pathname.length - tail.length)
    : null;
};

export function recordLinkResponse(request: Request): Response | undefined {
  const { pathname } = new URL(request.url);
  const token = inPath(pathname, record.openApiPath, 'token');
  if (token !== null) return recordResponse(token);
  const id = inPath(pathname, link.openApiPath, 'supplierPartyId');
  return id === null ? undefined : operatorResponse(request, id);
}
