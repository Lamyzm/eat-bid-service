/**
 * @module 책임: 확장 설치 글(`/help/install`)을 연다(#1713). 다른 글과 같은 꼴에 스토어로 가는 단추와, 휴대폰으로 연 사람이 할 일을 더한다. 설치를 돕는 사람이 전화와 카카오톡으로 알리는 주소다.
 */
import { constructMetadata } from '@/shell/site/metadata';

import { HelpArticleScreen } from '../_components/help-article-screen';
import { articleMetadata } from '../_utils/article-metadata';
import { INSTALL_ARTICLE } from '../_utils/start-articles';
import { InstallOnPc } from './_store/components/install-on-pc';
import { StoreButton } from './_store/components/store-button';

export const metadata = constructMetadata({
  ...articleMetadata(INSTALL_ARTICLE),
  image: { url: '/share/extension.png', alt: 'eatbid 확장 설치' }
});

export default function InstallPage() {
  return (
    <HelpArticleScreen
      article={INSTALL_ARTICLE}
      top={<InstallOnPc />}
      acts={{ store: <StoreButton /> }}
    />
  );
}
