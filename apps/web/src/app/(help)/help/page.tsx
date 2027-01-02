/**
 * @module 책임: 로그인하지 않아도 열리는 도움말 첫 화면(`/help`)을 연다(#1713). 이미 보낸 옛 링크(`/help#이름`)도 이 주소로 오므로 새 글로 잇는 일을 함께 한다.
 */
import { HELP_PATH, HELP_TROUBLE_PATH, MOVED_HELP_NAMES } from '@/routing/help';
import { constructMetadata } from '@/shell/site/metadata';

import { HelpHome } from './_home/components/help-home';
import { MovedHelp, type MovedName } from './_moved/components/moved-help';
import { helpArticle } from './_utils/help-shelves';

export const metadata = constructMetadata({
  title: '도움말',
  description: 'eatbid 로그인, 확장 설치, eaT에서 값 넣는 방법을 찾아요',
  path: HELP_PATH
});

const MOVED: readonly MovedName[] = MOVED_HELP_NAMES.map(([name, href]) => ({
  name,
  href,
  title: href === HELP_TROUBLE_PATH ? '문제 해결' : (helpArticle(name)?.title ?? '도움말')
}));

export default function HelpPage() {
  return (
    <MovedHelp names={MOVED}>
      <HelpHome />
    </MovedHelp>
  );
}
