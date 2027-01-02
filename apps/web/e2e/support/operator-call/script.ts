/**
 * @module 책임: 통화 대본의 지금 판을 들고 읽기와 저장에 답하는 브라우저 검증 전용 fixture다(#1693). 글은 모두 지어낸 것이다. 운영에서 쓰는 글은 저장소에 두지
 * 않는다.
 */
import {
  operatorCallScriptV1Operations,
  type OperatorCallScript,
  type OperatorCallScriptRevision
} from '@eatbid/contracts/api/v1/operator';

import { ME, NOW } from './state';

const script = operatorCallScriptV1Operations;

/** 화면에 보이는 길이를 실제와 비슷하게 맞춘 글이다. 말의 내용에는 뜻이 없다. */
export const FIRST_SCRIPT: OperatorCallScript = {
  steps: [
    {
      title: '첫 글',
      text: '시험에서 읽는 첫 글이에요. 여기에는 {담당자 이름}과 {번호 출처}와 {업체 이름}이 차례로 들어가고, 뒤에 짧은 글이 더 붙어요.'
    },
    {
      title: '숫자 글',
      text: '시험에서 읽는 둘째 글이에요. {바로 다음 순위 건수}이 들어가고, {가장 가까웠던 공고}의 {그 공고의 금액 차이}이 들어가요.'
    },
    { title: '마지막 글', text: '시험에서 읽는 마지막 글이에요. 빈자리가 없어요.' }
  ],
  replies: [
    { heard: '시험 말 하나예요?', text: '시험 답 하나예요.', result: null },
    { heard: '시험 말 둘', text: '시험 답 둘이에요.', result: 'later' },
    { heard: '셋째 시험 말이에요', text: '시험 답 셋이에요.', result: null },
    { heard: '넷째로 쓰는 시험 말이에요', text: '시험 답 넷이에요.', result: null },
    { heard: '다섯째 시험 말이에요?', text: '시험 답 다섯이에요.', result: null },
    { heard: '여섯째예요?', text: '시험 답 여섯이에요.', result: null },
    { heard: '일곱째로 쓰는 조금 긴 말이에요?', text: '시험 답 일곱이에요.', result: null },
    { heard: '여덟째 시험 말이에요?', text: '시험 답 여덟이에요.', result: null },
    { heard: '아홉째 시험 말이에요', text: '시험 답 아홉이에요.', result: null },
    { heard: '열째로 쓰는 조금 긴 말이에요?', text: '시험 답 열이에요.', result: null },
    { heard: '열한째로 쓰는 더 긴 시험 말이에요?', text: '시험 답 열하나예요.', result: null },
    { heard: '마지막 시험 말', text: '시험 답 열둘이에요.', result: 'refused' }
  ]
};

const firstRevision = (): OperatorCallScriptRevision => ({
  changeId: '1',
  script: FIRST_SCRIPT,
  changedAt: '2026-12-28T02:00:00Z',
  changedByPrincipalId: ME
});

let current: OperatorCallScriptRevision | null = firstRevision();

/** `empty`면 아직 대본을 쓰지 않은 처음 상태다. */
export function resetCallScript({ empty }: { readonly empty: boolean }): void {
  current = empty ? null : firstRevision();
}

export async function callScriptResponse(
  request: Request,
  me: string
): Promise<Response | undefined> {
  const { pathname } = new URL(request.url);
  if (pathname !== script.getOperatorCallScript.openApiPath) return undefined;
  if (request.method === 'GET')
    return Response.json(
      script.getOperatorCallScript.successResponses[200].schema.parse({ current })
    );
  const command = script.setOperatorCallScript.bodySchema.parse(await request.json());
  if (current !== null && command.basedOnChangeId !== current.changeId)
    return Response.json({ kind: 'changed-meanwhile', current });
  current = {
    changeId: String(Number(current?.changeId ?? '0') + 1),
    script: command.script,
    changedAt: NOW,
    changedByPrincipalId: me
  };
  return Response.json({ kind: 'saved', current });
}
