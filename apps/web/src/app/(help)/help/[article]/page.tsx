/**
 * @module 책임: 도움말 글 한 장(`/help/<이름>`)을 연다(#1713). 이름은 상태 사전이 정한 그대로라 확장과 사이트의 `도움말`이 바로 그 글을 연다.
 *
 * `params`는 Suspense 밖에서 기다린다. 있는 글은 빌드 때 이미 그려 두어 기다릴 것이 없고, 없는 이름은 응답이 나가기 전에 판정해야 404로 답한다.
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { HELP_ARTICLE_SLUGS, HELP_PATH } from '@/routing/help';
import { constructMetadata } from '@/shell/site/metadata';

import { HelpArticleScreen } from '../_components/help-article-screen';
import { SignPicture } from '../_picture/components/sign-picture';
import { articleMetadata } from '../_utils/article-metadata';
import { helpArticle } from '../_utils/help-shelves';
import { signToDraw } from '../_utils/help-signs';

type Props = PageProps<'/help/[article]'>;

export function generateStaticParams() {
  // 설치 글은 누를 것이 따로 있어 제 화면(`/help/install`)을 갖는다.
  return HELP_ARTICLE_SLUGS.filter((slug) => slug !== 'install').map((article) => ({ article }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const article = helpArticle((await params).article);
  if (article === undefined) return constructMetadata({ title: '도움말', path: HELP_PATH });
  return constructMetadata(articleMetadata(article));
}

export default async function HelpArticlePage({ params }: Props) {
  const article = helpArticle((await params).article);
  if (article === undefined) notFound();
  const sign = signToDraw(article.slug);
  return (
    <HelpArticleScreen
      article={article}
      top={sign === undefined ? null : <SignPicture sign={sign} />}
    />
  );
}
