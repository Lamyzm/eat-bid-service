/**
 * @module 책임: 로그인 없이 열리는 공개 도움말 `/help`를 첫 화면(확장 설치·문구 찾기), 설치 안내, 글 화면으로 조립한다(ADR 0096, #1596).
 *
 * 세션도 API도 읽지 않는 정적 화면이다. 로그인이 막힌 사람, 랜딩에서 온 사람, 확장에서 온 사람이 모두 같은 글에 닿아야 해서 로그인 게이트
 * 밖(`proxy.ts`의 열린 화면 목록)에 둔다. 공개 화면이라 입금 계좌는 싣지 않는다(PDR-0017 결정 9). 화면은 모두 서버가 그려 두고, 브라우저는 주소의
 * `#` 이름으로 그중 하나만 보인다 — 확장이 여는 `/help#<이름>`이 그 글로 바로 닿는다.
 */
import { GuideScreen } from '@/entities/extension-support/components/guide-screen';
import { businessInfo } from '@/shell/site/business-info';
import { constructMetadata } from '@/shell/site/metadata';

import { HelpArticle } from './_guide/components/help-article';
import { HelpFind } from './_guide/components/help-find';
import { HelpHome } from './_guide/components/help-home';
import { HelpInstall } from './_guide/components/help-install';
import { HelpName } from './_guide/components/help-name';
import { HelpPicture } from './_guide/components/help-picture';
import { HelpScreen, HelpSelection } from './_guide/components/help-selection';
import { HelpShelves } from './_guide/components/help-shelves';
import { HelpSiblings } from './_guide/components/help-siblings';
import { HELP_SIGNS, helpGroupOf, helpGroups, helpTopics } from './_guide/utils/help-groups';
import { helpArticles } from './_guide/utils/help-guide';
import { HELP_HOME_ID } from './_guide/utils/help-place';
import { helpSearchTexts } from './_guide/utils/help-search';

export const metadata = constructMetadata({
  title: '도움말',
  description: 'eatbid 확장 설치, 화면에 뜬 문구 찾기, 처음 시작할 때, 이용권과 문의',
  path: '/help'
});

const TITLE_ID = 'help-title';

const ARTICLES = helpArticles(businessInfo.contactPhone);
const GROUPS = helpGroups(ARTICLES);
const NAMES = {
  articles: ARTICLES.map((article) => article.id),
  groups: GROUPS.map((group) => group.id)
};
const TOPICS = helpTopics(GROUPS);

export default function HelpPage() {
  return (
    <GuideScreen labelledBy={TITLE_ID} slot='help'>
      <HelpSelection names={NAMES}>
        <HelpScreen id={HELP_HOME_ID} labelledBy={TITLE_ID} first>
          <HelpHome titleId={TITLE_ID}>
            <HelpFind
              texts={helpSearchTexts(ARTICLES)}
              topics={TOPICS.map(({ id, name, where }) => ({
                id,
                name: <HelpName name={name} />,
                where
              }))}
            >
              <HelpShelves groups={GROUPS} />
            </HelpFind>
          </HelpHome>
        </HelpScreen>
        <HelpInstall />
        {ARTICLES.map((article) => {
          const sign = HELP_SIGNS.find((item) => item.id === article.id);
          return (
            <HelpArticle
              key={article.id}
              article={article}
              side={
                sign === undefined ? (
                  <HelpSiblings group={helpGroupOf(article.id, GROUPS)} current={article.id} />
                ) : (
                  <HelpPicture sign={sign} />
                )
              }
            />
          );
        })}
      </HelpSelection>
    </GuideScreen>
  );
}
