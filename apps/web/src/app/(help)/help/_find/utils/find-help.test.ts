import { Temporal } from '@eatbid/domain';
import {
  CUSTOMER_STATES,
  FLOOR_88_NO_VALUE,
  NO_VALUE_WORD,
  customerStateCopy
} from '@eatbid/state-words';
import { describe, expect, test } from 'bun:test';

import { buildHelpArticleRoute } from '@/routing/help';

import { HELP_ARTICLES } from '@/app/(help)/help/_utils/help-shelves';
import { findHelp } from './find-help';

const first = (typed: string) => findHelp(typed)[0]?.href;
const slugs = (typed: string) => findHelp(typed).map(({ href }) => href.replace('/help/', ''));
const STATES = Object.values(CUSTOMER_STATES);

describe('도움말 찾기', () => {
  test('화면에 뜬 글을 그대로 적으면 그 답이 맨 앞에 나온다', () => {
    const signs = STATES.flatMap(({ title, help }) =>
      help === undefined || typeof title !== 'string' ? [] : [[title, help] as const]
    );
    expect(signs.length).toBeGreaterThan(10);
    expect(signs.map(([title]) => first(title))).toEqual(
      signs.map(([, help]) => buildHelpArticleRoute(help))
    );
  });

  test('날짜와 곳 수가 든 글은 숫자가 달라도 찾는다', () => {
    const today = Temporal.PlainDate.from('2027-03-02');
    const ending = customerStateCopy('value.pass-ending', {
      today,
      expiresOn: today.add({ days: 5 })
    });
    const some = customerStateCopy('business.checking-some', { businesses: ['가', '나', '다'] });
    expect(first(ending.title)).toBe('/help/value-pass-ending');
    expect(first(some.title)).toBe('/help/business-checking-some');
  });

  test('확장의 큰 숫자 자리에 뜨는 짧은 말로도 찾는다', () => {
    expect(first(NO_VALUE_WORD)).toBe('/help/value-not-offered');
    expect(first(FLOOR_88_NO_VALUE)).toBe('/help/value-not-offered');
    expect(first(String(CUSTOMER_STATES['value.not-yet'].label))).toBe('/help/value-not-yet');
  });

  test('글 제목을 그대로 적으면 그 글이 맨 앞에 나온다', () => {
    expect(HELP_ARTICLES.map(({ title }) => first(title))).toEqual(
      HELP_ARTICLES.map(({ slug }) => buildHelpArticleRoute(slug))
    );
  });

  test('띄어쓰기를 빼거나 기억나는 만큼만 적어도 찾는다', () => {
    expect(first('아직계산전')).toBe('/help/value-not-yet');
    expect(first('값이 안 나와요')).toBe('/help/value-not-yet');
    expect(first('압정')).toBe('/help/open-panel');
    expect(findHelp('압정').map(({ href }) => href)).toContain('/help/install');
    expect(first('금액 칸에 넣기')).toBe('/help/fill-amount');
  });

  test('글 끝에만 적힌 말로도 찾는다', () => {
    expect(first('엣지')).toBe('/help/install');
    expect(findHelp('열기 단추가 없어요').map(({ href }) => href)).toContain('/help/open-panel');
  });

  test('낱말의 차례가 글과 달라도 모두 든 글을 찾는다', () => {
    expect(first('업체 추가')).toBe('/help/sign-in-and-register');
    expect(first('크롬 압정')).toBe('/help/install');
  });

  test.each([
    ['값이 안 나와요', ['value-not-yet', 'value-not-offered']],
    ['값이 안나와요', ['value-not-yet', 'value-not-offered']],
    ['금액이 안 들어가요', ['fill-amount']],
    ['안 보여요', ['open-panel', 'value-not-yet', 'value-not-offered']],
    ['설치', ['install', 'fill-amount', 'open-panel']],
    ['엣지', ['install']],
    ['휴대폰', ['sign-in-and-register']],
    ['88', ['value-not-offered']],
    ['품목', ['value-notices']],
    ['입금', ['value-pass-waiting', 'value-pass-ended', 'extend']],
    ['계좌', ['value-pass-waiting', 'extend', 'value-pass-ended']],
    ['e 단추가 없어요', ['open-panel', 'fill-amount']]
  ])('고객이 적을 말 `%s`에는 그 답만 나온다', (typed, answers) => {
    expect(slugs(typed)).toEqual(answers);
  });

  test.each([
    ['로그인이 안 돼요', ['eatbid-sign-in', 'eat-sign-in']],
    ['로그인이 안 돼요?', ['eatbid-sign-in', 'eat-sign-in']],
    ['로그인 안되요', ['eatbid-sign-in', 'eat-sign-in']],
    ['확장이 안 보여요', ['open-panel']],
    ['사업자번호 바꾸기', ['firm-unobserved', 'sign-in-and-register']],
    ['사업자번호를 바꾸려면', ['firm-unobserved', 'sign-in-and-register']],
    ['전화번호', ['value-pass-waiting', 'extend']],
    ['전화번호 바꾸기', ['value-pass-waiting', 'extend']],
    ['설치가 안 돼요', ['install']],
    ['어떻게 해지하나요', ['cancel']],
    ['회원해지', ['cancel']],
    ['이용권해지방법', ['cancel']],
    ['휴대폰으로', ['sign-in-and-register']],
    ['엣지로', ['install']],
    ['휴대폰으로 되나요', ['sign-in-and-register']],
    ['엣지에서 안 돼요', ['install']],
    ['eaT 로그인', ['eat-sign-in']],
    ['퍼즐이 없어요', ['open-panel']],
    ['입금했는데 안 나와요', ['value-pass-waiting', 'value-pass-ended']],
    ['추천값이 안 나와요', ['value-not-yet', 'value-not-offered']],
    ['추천값이 안 보여요', ['value-not-yet', 'value-not-offered']],
    ['추천값이 없어요', ['value-not-offered', 'value-not-yet']],
    ['eatbid 추천이 안 나와요', ['value-not-yet', 'value-not-offered', 'value-notices']]
  ])('조사와 말끝이 붙은 `%s`에도 그 답만 나온다', (typed, answers) => {
    expect(slugs(typed)).toEqual(answers);
  });

  test.each([
    ['핸드폰', '휴대폰'],
    ['스마트폰으로 되나요', '휴대폰으로 되나요'],
    ['열기 버튼이 없어요', '열기 단추가 없어요'],
    ['e 버튼이 없어요', 'e 단추가 없어요'],
    ['안보임', '안 보여요'],
    ['값이 안 나옴', '값이 안 나와요'],
    ['로그인 안 됨', '로그인 안 돼요'],
    ['금액 안들어감', '금액 안 들어가요']
  ])('`%s`로 적어도 `%s`와 같은 글이 나온다', (typed, ours) => {
    expect(slugs(ours)).not.toEqual([]);
    expect(slugs(typed)).toEqual(slugs(ours));
  });

  test.each([['값을 어떻게 넣나요'], ['값을 넣고 싶어요'], ['값을 넣으려면']])(
    '한 글자인 `값`에 조사가 붙은 `%s`에도 값 넣는 글이 맨 앞에 나온다',
    (typed) => {
      expect(slugs(typed)[0]).toBe('fill-amount');
    }
  );

  test.each([
    ['사업장 등록이 안 돼요', ['business-unregistered', 'sign-in-and-register']],
    ['사업장 등록 안 됨', ['business-unregistered', 'sign-in-and-register']],
    ['로그인 안보임', ['sign-in-and-register', 'eatbid-sign-in', 'eat-sign-in']],
    ['단추가 안 돼요', ['open-panel']],
    ['버튼이 안 돼요', ['open-panel']]
  ])('증상이 다른 글의 본문에만 있는 `%s`에는 묻는 일의 글이 나온다', (typed, answers) => {
    expect(slugs(typed)).toEqual(answers);
  });

  test('사업장이 안 나온다고 적으면 사업장 글만 나온다', () => {
    const found = slugs('사업장이 안 나와요');
    expect(found).toContain('business-unregistered');
    expect(found).not.toContain('eatbid-sign-in');
    expect(found).not.toContain('value-pass-waiting');
  });

  test('문장과 문장이 이어진 자리에서 생긴 말이나 숫자를 뺀 한 글자로는 찾지 않는다', () => {
    expect(slugs('요금')).toEqual(['value-pass-waiting']);
    expect(findHelp('5번')).toEqual([]);
    expect(findHelp('3일')).toEqual([]);
  });

  test('낱말이 모두 든 글이 없으면 많이 든 글부터 내고, 증상만 같은 글은 뺀다', () => {
    expect(first('구글 계정 메일 바꾸기 zzzz')).toBe('/help/other-account');
    expect(slugs('크롬 zzzz')).toEqual(['install']);
    expect(slugs('압정이 없어요 zzzz')).toEqual(['open-panel']);
  });

  test('아직 답이 정해지지 않은 말에는 관계없는 글을 내지 않는다', () => {
    expect(findHelp('얼마예요')).toEqual([]);
    expect(findHelp('환불')).toEqual([]);
    expect(findHelp('환불해 주세요')).toEqual([]);
  });

  test('아직 옮기지 않은 화면 글은 옛 설명서의 그 자리로 간다', () => {
    expect(first('홈')).toBe('/guide#8');
  });

  test('맞는 글이 없거나 빈 칸이면 아무것도 내지 않는다', () => {
    expect(findHelp('zzzz')).toEqual([]);
    expect(findHelp('  ')).toEqual([]);
  });
});
