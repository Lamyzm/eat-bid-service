/**
 * @module 책임: 문구 그림이 없는 글 옆에 같은 묶음의 글 목록을 둔다. 차례로 읽는 글(처음 시작할 때)은 여기서 다음 글로 간다. 좁은 창에서는 묶음
 * 이름만 남아 그 묶음으로 돌아가는 길이 된다(#1596).
 */
import { Icons } from '@/shared/ui/icons';

import type { HelpGroup, HelpTopicId } from '../utils/help-groups';

import { HelpName } from './help-name';
import { HelpPick } from './help-selection';

export function HelpSiblings({
  group,
  current
}: {
  readonly group: HelpGroup;
  readonly current: HelpTopicId;
}) {
  return (
    <nav data-slot='help-siblings' aria-label={group.title}>
      <HelpPick to={group.id} data-slot='help-siblings-title'>
        <Icons.chevronLeft aria-hidden='true' />
        {group.title}
      </HelpPick>
      <ul>
        {group.items.map((item) => (
          <li key={item.id}>
            <HelpPick
              to={item.id}
              data-slot='help-sibling'
              aria-current={item.id === current ? 'true' : undefined}
            >
              <HelpName name={item.name} />
            </HelpPick>
          </li>
        ))}
      </ul>
    </nav>
  );
}
