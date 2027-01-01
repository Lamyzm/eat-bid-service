/**
 * @module 책임: 찾기 칸 아래에 서는 목록들 — 묶음 여섯을 고르는 목록과, 묶음마다 그 안의 글 목록 — 을 그린다. 누르면 같은 자리에서 바뀐다(#1596).
 * 처음 온 사람이 먼저 볼 사용 설명서는 묶음 위에 두고, 누르면 그 화면으로 간다(#1633).
 */
import Link from 'next/link';
import { Fragment } from 'react';

import { Icons } from '@/shared/ui/icons';

import type { HelpGroup } from '../utils/help-groups';
import { HELP_FIND_ID } from '../utils/help-place';

import { HelpName } from './help-name';
import { HelpRow } from './help-row';
import { HelpPick, HelpShelf } from './help-selection';

/** 묶음 이름 아래 한 줄이다. 조각으로 나눠 그리면 글꼴이 도착할 때 뒤 조각이 옆으로 밀려서, 만료 표지가 없는 묶음은 글 하나로 잇는다. */
function Names({ group }: { readonly group: HelpGroup }) {
  const names = group.items.map((item) => item.name);
  if (!names.includes(null)) return names.join(', ');
  return group.items.map((item, index) => (
    <Fragment key={item.id}>
      {index === 0 ? '' : ', '}
      <HelpName name={item.name} />
    </Fragment>
  ));
}

export function HelpShelves({ groups }: { readonly groups: readonly HelpGroup[] }) {
  return (
    <>
      <HelpShelf label='도움말 묶음'>
        <ul>
          <li>
            <Link href='/guide' data-slot='help-row'>
              <HelpRow name='사용 설명서' note='사진을 보면서 차례로 따라 해요' />
            </Link>
          </li>
          {groups.map((group) => (
            <li key={group.id}>
              <HelpPick to={group.id} data-slot='help-row'>
                <HelpRow name={group.title} note={<Names group={group} />} />
              </HelpPick>
            </li>
          ))}
        </ul>
      </HelpShelf>
      {groups.map((group) => (
        <HelpShelf key={group.id} id={group.id} label={group.title}>
          <HelpPick to={HELP_FIND_ID} data-slot='help-shelf-back'>
            <Icons.chevronLeft aria-hidden='true' />
            {group.title}
          </HelpPick>
          <ul>
            {group.items.map((item) => (
              <li key={item.id}>
                <HelpPick to={item.id} data-slot='help-row'>
                  <HelpRow name={<HelpName name={item.name} />} note={item.where} />
                </HelpPick>
              </li>
            ))}
          </ul>
        </HelpShelf>
      ))}
    </>
  );
}
