/**
 * @module 책임: 로그인 없이 열리는 `확장 설치` 화면을 조립한다(#1595·#1596, PDR-0038 결정 6).
 *
 * 설치를 돕는 사람이 전화로 "확장 설치를 눌러 보세요" 한마디로 안내할 수 있어야 해서 세션도 API도 읽지 않는 정적 화면이다. 안내는 도움말의
 * `/help#install`과 같은 부품이다.
 */
import Link from 'next/link';

import { GuideScreen } from '@/entities/extension-support/components/guide-screen';
import { InstallWalk } from '@/entities/extension-support/components/install-walk';
import { buttonVariants } from '@/shared/ui/button';
import { constructMetadata } from '@/shell/site/metadata';

export const metadata = constructMetadata({
  title: '확장 설치',
  description: 'eatbid 크롬 확장을 사진을 보면서 설치해요',
  path: '/extension',
  image: { url: '/share/extension.png', alt: 'eatbid 확장 설치' }
});

export default function ExtensionPage() {
  return (
    <GuideScreen labelledBy='extension-title' slot='extension'>
      <InstallWalk
        titleId='extension-title'
        active
        done={
          <Link href='/guide' data-slot='guide-button' data-look='ink' className={buttonVariants()}>
            사용 설명서 보기
          </Link>
        }
      />
    </GuideScreen>
  );
}
