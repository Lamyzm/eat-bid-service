/** @module 책임: 화면에 뜬 글의 답을 모두 모은 `문제 해결` 화면(`/help/trouble`)을 연다(#1713). */
import { HELP_TROUBLE_PATH } from '@/routing/help';
import { constructMetadata } from '@/shell/site/metadata';

import { HelpTrouble } from './_components/help-trouble';

export const metadata = constructMetadata({
  title: '문제 해결',
  description: '화면에 뜬 글로 eatbid 도움말을 찾아요',
  path: HELP_TROUBLE_PATH
});

export default function HelpTroublePage() {
  return <HelpTrouble />;
}
