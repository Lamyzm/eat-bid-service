/** @module 책임: 화면에 뜬 글을 모두 갈래별로 세운다(#1713). 글이 뜨는 까닭이 같은 것끼리 묶는다. */
import { HelpRows } from '@/app/(help)/help/_components/help-rows';
import { HELP_SIGN_GROUPS, signRow } from '@/app/(help)/help/_utils/help-signs';
import './help-trouble.css';

const TITLE_ID = 'trouble-title';

export function HelpTrouble() {
  return (
    <section data-slot='help-trouble' aria-labelledby={TITLE_ID}>
      <h1 id={TITLE_ID}>문제 해결</h1>
      <p>화면에 뜬 것과 같은 글을 누르면 할 일이 나와요.</p>
      <div>
        {HELP_SIGN_GROUPS.map(({ id, title, signs }) => (
          <section key={id}>
            <h2>{title}</h2>
            <HelpRows rows={signs.map(signRow)} />
          </section>
        ))}
      </div>
    </section>
  );
}
