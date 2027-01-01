/** @module 책임: 지금 브라우저를 읽어 크롬 확장을 추가하는 자리에 둘 것(`AddPlace`)을 돌려준다. 고르는 규칙은 `add-place`가 갖는다. */
'use client';

import { addPlaceOf, type AddPlace } from '../utils/add-place';

import { useBrowserKind } from './use-browser-kind';
import { useSidePanelSupport } from './use-side-panel-support';

export function useAddPlace(storeUrl: string | null): AddPlace {
  return addPlaceOf(useBrowserKind(), useSidePanelSupport(), storeUrl);
}
