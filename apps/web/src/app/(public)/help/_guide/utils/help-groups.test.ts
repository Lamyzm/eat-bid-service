import { describe, expect, it } from 'bun:test';

import { Temporal } from '@eatbid/domain';
import { CUSTOMER_STATES, HELP_GUIDE_ANCHORS } from '@eatbid/state-words';

import { HELP_SIGNS, helpGroupOf, helpGroups, helpTopics, passEndingSign } from './help-groups';
import { helpArticles } from './help-guide';
import { HELP_FIND_ID, HELP_HOME_ID } from './help-place';

const articles = helpArticles(null);
const groups = helpGroups(articles);

describe('도움말 묶음', () => {
  it('상태 사전에서 도움말이 있는 표지마다 문구가 하나씩 있다', () => {
    const anchors = Object.values(CUSTOMER_STATES).flatMap((state) =>
      state.help === undefined ? [] : [state.help]
    );
    expect(HELP_SIGNS.map((item) => item.id).toSorted()).toEqual(anchors.toSorted());
  });

  it('문구는 상태 사전의 패널 글과 같다', () => {
    const signs = HELP_SIGNS.map((item) => item.sign);
    expect(signs).toContain(CUSTOMER_STATES['value.not-yet'].title as string);
    expect(signs).toContain(CUSTOMER_STATES['value.pass-waiting'].title as string);
    expect(signs).toContain('사업장 2곳은 확인 중이에요');
  });

  it('만료 표지는 오늘부터 7일 안의 날짜로 패널 칩 글을 만든다', () => {
    expect(passEndingSign(Temporal.PlainDate.from('2026-12-19'))).toBe('12-25 만료');
    expect(passEndingSign(Temporal.PlainDate.from('2026-12-28'))).toBe('2027-01-03 만료');
  });

  it('옛 말 `이용권 밖`은 화면에 없다', () => {
    const text = [
      ...HELP_SIGNS.flatMap((item) => (item.sign === null ? [] : [item.sign])),
      ...articles.flatMap((article) => [article.title, ...article.steps])
    ].join('\n');
    expect(text).not.toContain('이용권 밖');
  });

  it('모든 글과 설치 안내가 묶음에서 닿고 글마다 이름이 하나다', () => {
    const topics = helpTopics(groups).map((topic) => topic.id);
    expect(new Set(topics).size).toBe(topics.length);
    expect(topics.toSorted()).toEqual(
      [...articles.map((article) => article.id), HELP_GUIDE_ANCHORS.install].toSorted()
    );
  });

  it('처음 시작할 때는 준비 순서 링크의 이름으로 열리고 하는 차례대로 선다', () => {
    const start = groups.find((group) => group.id === HELP_GUIDE_ANCHORS.start);
    expect(start?.items.map((item) => item.name)).toEqual([
      '로그인과 사업장 등록',
      '이용권과 입금',
      '확장 설치',
      '확장 열기'
    ]);
  });

  it('주소 이름은 화면·묶음·글이 서로 겹치지 않는다', () => {
    const names = [
      HELP_HOME_ID,
      HELP_FIND_ID,
      HELP_GUIDE_ANCHORS.install,
      ...groups.map((group) => group.id),
      ...articles.map((article) => article.id)
    ];
    expect(new Set(names).size).toBe(names.length);
  });

  it('두 묶음에 든 글은 문구 쪽 묶음과 이름을 쓴다', () => {
    expect(helpGroupOf('value-pass-waiting', groups).id).toBe('passes');
    expect(helpGroupOf('open-panel', groups).id).toBe('start');
    expect(helpTopics(groups).find((topic) => topic.id === 'value-pass-waiting')?.name).toBe(
      '이용권 없음'
    );
  });
});
