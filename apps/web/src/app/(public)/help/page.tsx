/**
 * @module 책임: 로그인 없이 열리는 공개 도움말 `/help`를 묶음·글·문의로 조립한다(ADR 0096, onboarding spec §1.4).
 *
 * 세션도 API도 읽지 않는 정적 화면이다. 로그인이 막힌 사람, 랜딩에서 온 사람, 확장 표지에서 온 사람이 모두 같은 글에 닿아야 해서
 * 로그인 게이트 밖(`proxy.ts`의 열린 화면 목록)에 둔다. 공개 화면이라 입금 계좌는 싣지 않는다(PDR-0017 결정 9).
 */
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { constructMetadata } from '@/shell/site/metadata';

import { HelpArticle } from './_guide/components/help-article';
import { HelpContactGroup } from './_guide/components/help-contact';
import { HelpContents } from './_guide/components/help-contents';
import { HELP_GROUPS } from './_guide/utils/help-guide';

export const metadata = constructMetadata({
  title: '도움말',
  description: 'eatbid 시작하기, 크롬 확장 추가하기, 값이 안 뜰 때, 이용권과 문의',
  path: '/help'
});

export default function HelpPage() {
  return (
    <PageFrame width='wide' labelledBy='help-title' slot='help'>
      <PageHeader id='help-title' title='도움말' />
      <div className='grid gap-10 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-16'>
        <HelpContents groups={HELP_GROUPS} />
        <div className='grid gap-14'>
          {HELP_GROUPS.map((group) => (
            // 묶음이 h2, 글이 h3이다. 글을 h2로 올리면 묶음 이름이 제목 단계 밖으로 빠져 낭독기 목차에서 글이 어느 묶음인지 사라진다.
            <section key={group.id} aria-labelledby={group.id} className='grid gap-8'>
              <h2 id={group.id} className='scroll-mt-28! text-title font-bold text-ink-1'>
                {group.title}
              </h2>
              <div className='grid gap-9'>
                {group.articles.map((article) => (
                  <HelpArticle key={article.id} article={article} />
                ))}
              </div>
            </section>
          ))}
          <HelpContactGroup />
        </div>
      </div>
    </PageFrame>
  );
}
