import { describe, expect, it } from 'bun:test';

import { CUSTOMER_STATES } from '@eatbid/state-words';

import { helpArticles } from './help-guide';

const PHONE = '02-0000-0000';
const withPhone = helpArticles(PHONE);
const withoutPhone = helpArticles(null);

/** 확장·사이트 화면·문서가 `/help#<이름>`으로 여는 글이다. 이름을 지우거나 바꾸면 이미 깔린 확장의 링크가 끊긴다(ADR 0096 결정 3). */
const LINKED_IDS = [
  'sign-in-and-register',
  'other-account',
  'value-pass-waiting',
  'open-panel',
  'value-not-yet',
  'value-not-offered',
  'business-checking',
  'business-checking-some',
  'business-other-owner',
  'business-unregistered',
  'firm-unobserved',
  'eatbid-sign-in',
  'eatbid-setup',
  'eatbid-forbidden',
  'eat-sign-in',
  'eat-open-detail',
  'extend',
  'cancel',
  'value-pass-ending',
  'value-pass-ended'
];

describe('도움말 글 목록', () => {
  it('링크로 열던 글이 하나도 사라지지 않는다', () => {
    expect(withPhone.map((article) => article.id).toSorted()).toEqual(
      expect.arrayContaining(LINKED_IDS.toSorted())
    );
    expect(new Set(withPhone.map((article) => article.id)).size).toBe(withPhone.length);
  });

  it('상태 사전에서 도움말이 있는 표지마다 같은 id의 글이 있다', () => {
    const anchors = Object.values(CUSTOMER_STATES).flatMap((state) =>
      state.help === undefined ? [] : [state.help]
    );
    expect(anchors.length).toBeGreaterThan(0);
    for (const anchor of anchors) {
      expect([anchor, withPhone.some((article) => article.id === anchor)]).toEqual([anchor, true]);
    }
  });

  it('글 제목은 질문이 아니고 단계는 두 개에서 다섯 개 사이의 해요체 문장이다', () => {
    for (const article of [...withPhone, ...withoutPhone]) {
      expect([article.id, article.title.endsWith('?')]).toEqual([article.id, false]);
      expect([article.id, article.steps.length >= 2 && article.steps.length <= 5]).toEqual([
        article.id,
        true
      ]);
      for (const step of article.steps) {
        expect([step, step.endsWith('요.')]).toEqual([step, true]);
      }
    }
  });

  it('문의 번호가 없으면 어느 글도 번호로 전화하라고 하지 않는다', () => {
    const steps = withoutPhone.flatMap((article) => article.steps);
    expect(steps.filter((step) => step.includes('문의 번호'))).toEqual([]);
    expect(withoutPhone.map((article) => article.id)).toEqual(
      withPhone.map((article) => article.id)
    );
  });

  it('문의 번호가 있으면 번호로 전화하는 단계가 그대로 나온다', () => {
    const changed = withPhone.filter(
      (article, index) => article.steps !== withoutPhone[index]?.steps
    );
    expect(changed.length).toBeGreaterThan(0);
    for (const article of changed) {
      expect([article.id, article.steps.some((step) => step.includes('문의 번호'))]).toEqual([
        article.id,
        true
      ]);
    }
  });

  it('입금 계좌는 공개 화면에 싣지 않는다', () => {
    const text = [...withPhone, ...withoutPhone]
      .flatMap((article) => [article.title, ...article.steps])
      .join('\n');
    expect(text).not.toMatch(/계좌번호|예금주/);
  });

  it('단계 글의 링크는 이름 붙은 바깥 주소만 가리킨다', () => {
    const keys = withPhone.flatMap((article) =>
      article.steps.flatMap((step) =>
        [...step.matchAll(/\]\(([a-z]+)\)/g)].map((match) => match[1])
      )
    );
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.filter((key) => key !== 'eat')).toEqual([]);
  });

  it('값을 드리지 않는 까닭은 계약한 지역으로 말하고 다른 고객이나 등록 순서를 말하지 않는다', () => {
    const steps = withPhone.find((article) => article.id === 'value-not-offered')?.steps ?? [];
    expect(steps.filter((step) => step.includes('계약한 지역'))).toHaveLength(2);
    expect(steps.some((step) => step.includes('다른 지역의 공고'))).toBe(true);
    const text = [...withPhone, ...withoutPhone].flatMap((article) => article.steps).join('\n');
    expect(text).not.toMatch(/다른 고객|뒤에 등록|사업장 수는 정해져/);
  });

  it('아직 계산 전 글만 문의 줄을 두지 않는다', () => {
    expect(withPhone.filter((article) => !article.contact).map((article) => article.id)).toEqual([
      'value-not-yet'
    ]);
  });
});
