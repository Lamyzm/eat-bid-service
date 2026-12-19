/**
 * @module 책임: 로그인 없이 열리는 공개 도움말 `/help`를 패널 표지 카드·시작하기 띠·답 칸으로 조립한다(ADR 0096, PDR-0017 결정 7, #1145).
 *
 * 세션도 API도 읽지 않는 정적 화면이다. 로그인이 막힌 사람, 랜딩에서 온 사람, 확장 표지에서 온 사람이 모두 같은 글에 닿아야 해서
 * 로그인 게이트 밖(`proxy.ts`의 열린 화면 목록)에 둔다. 공개 화면이라 입금 계좌는 싣지 않는다(PDR-0017 결정 9).
 * 글은 모두 서버가 그려 두고, 브라우저는 주소의 `#anchor`로 그중 하나만 보인다 — 확장이 여는 `/help#<anchor>`가 그 글로 바로 닿는다.
 */
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { constructMetadata } from '@/shell/site/metadata';

import { HelpArticle } from './_guide/components/help-article';
import { HelpCardGroups, HelpOtherArticles } from './_guide/components/help-cards';
import { HelpAnswer, HelpSelection } from './_guide/components/help-selection';
import { HelpStartBand, HelpStartSteps } from './_guide/components/help-start';
import {
  HELP_CARD_GROUPS,
  HELP_DEFAULT_ID,
  HELP_OTHER_ARTICLES,
  HELP_START_ID,
  HELP_START_STEPS,
  helpArticleSection,
  helpNextStep
} from './_guide/utils/help-cards';
import { HELP_ARTICLES, helpArticle } from './_guide/utils/help-guide';

export const metadata = constructMetadata({
  title: '도움말',
  description: 'eatbid 확장 패널에 값 대신 다른 글이 떴을 때 할 일, 시작하기, 이용권과 문의',
  path: '/help'
});

// 답 칸이 보일 수 있는 글과 그 제목이다. 시작하기 순서의 제목은 `HelpStartSteps`의 제목과 같다.
const ANSWER_TITLES: Readonly<Record<string, string>> = Object.fromEntries([
  [HELP_START_ID, '시작하기'],
  ...HELP_ARTICLES.map((article) => [article.id, article.title] as const)
]);

function titled(id: (typeof HELP_ARTICLES)[number]['id']) {
  return { id, title: helpArticle(id).title };
}

export default function HelpPage() {
  return (
    <PageFrame width='panels' labelledBy='help-title' slot='help'>
      <PageHeader id='help-title' title='패널에 뜬 문구로 찾기' />
      <HelpSelection titles={ANSWER_TITLES} defaultId={HELP_DEFAULT_ID}>
        <HelpStartBand startId={HELP_START_ID} />
        <div className='grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_26rem]'>
          <div className='grid gap-8'>
            <HelpCardGroups groups={HELP_CARD_GROUPS} />
            <HelpOtherArticles articles={HELP_OTHER_ARTICLES.map(titled)} />
          </div>
          {/* 답 칸은 넓은 폭에서 위 머리 아래에 붙어, 아래쪽 카드를 눌러도 답이 같은 자리에 열린다. 글이 화면보다 길면 칸 안에서 내린다. */}
          <section
            aria-label='고른 글'
            className='rounded-panel bg-panel p-6 shadow-panel lg:sticky lg:top-[calc(var(--workspace-header-height)+1rem)] lg:max-h-[calc(100dvh-var(--workspace-header-height)-2rem)] lg:overflow-y-auto'
          >
            <HelpAnswer id={HELP_START_ID}>
              <HelpStartSteps startId={HELP_START_ID} steps={HELP_START_STEPS.map(titled)} />
            </HelpAnswer>
            {HELP_ARTICLES.map((article) => {
              const next = helpNextStep(article.id);
              return (
                <HelpAnswer key={article.id} id={article.id}>
                  <HelpArticle
                    article={article}
                    section={helpArticleSection(article.id)}
                    next={next === null ? null : titled(next)}
                  />
                </HelpAnswer>
              );
            })}
          </section>
        </div>
      </HelpSelection>
    </PageFrame>
  );
}
