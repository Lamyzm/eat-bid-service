import { describe, expect, test } from 'bun:test';

import {
  ME,
  OTHER,
  callFirm,
  callListResponse
} from '@/app/(admin)/admin/firms/__fixtures__/calls';

import { holderOf, nextStepOf } from './call-standing';

const viewer = callListResponse();
const heldBy = (principalId: string) => ({ holder: { principalId, throughOn: '2027-01-07' } });
const callBy = (principalId: string) => ({
  openCall: { callId: '9', principalId, startedAt: '2027-01-05T02:50:00Z' }
});

describe('맡은 사람', () => {
  test('아무도 맡지 않았으면 비어 있고, 맡았으면 이름과 기한을 적는다', () => {
    expect(holderOf(callFirm('1'), viewer)).toEqual({ kind: 'open' });
    expect(holderOf(callFirm('1', heldBy(OTHER)), viewer)).toEqual({
      kind: 'held',
      name: '담당자 2',
      mine: false,
      through: '1월 7일까지 맡음'
    });
  });

  test('통화 중인 사람이 맡은 사람보다 먼저다', () => {
    const firm = callFirm('1', { ...heldBy(OTHER), ...callBy(ME) });
    expect(holderOf(firm, viewer)).toEqual({ kind: 'on-call', name: '담당자 1', mine: true });
  });

  test('전화하지 않을 업체는 맡기를 보이지 않는다', () => {
    expect(holderOf(callFirm('1', { declined: true }), viewer)).toEqual({ kind: 'closed' });
  });
});

describe('지금 할 일', () => {
  test('번호가 없으면 번호부터 적는다', () => {
    expect(nextStepOf(callFirm('1', { phone: null }), viewer)).toEqual({ kind: 'add-phone' });
    expect(nextStepOf(callFirm('1'), viewer)).toEqual({ kind: 'ready' });
  });

  test('다른 담당자가 맡았으면 번호가 없어도 넘겨받기가 먼저다', () => {
    const firm = callFirm('1', { phone: null, ...heldBy(OTHER) });
    expect(nextStepOf(firm, viewer)).toEqual({ kind: 'take-over', name: '담당자 2' });
  });

  test('내가 통화 중이면 다른 까닭보다 먼저 그 통화로 돌아간다', () => {
    const resume = { kind: 'resume', callId: '9' } as const;
    expect(nextStepOf(callFirm('1', callBy(ME)), viewer)).toEqual(resume);
    const firm = callFirm('1', { declined: true, phone: null, ...heldBy(OTHER), ...callBy(ME) });
    expect(nextStepOf(firm, viewer)).toEqual(resume);
  });

  test('다른 담당자가 통화 중이거나 전화하지 않을 업체면 할 일이 없다', () => {
    expect(nextStepOf(callFirm('1', callBy(OTHER)), viewer)).toEqual({
      kind: 'on-call',
      name: '담당자 2'
    });
    expect(nextStepOf(callFirm('1', { declined: true, ...callBy(OTHER) }), viewer)).toEqual({
      kind: 'declined'
    });
  });
});
