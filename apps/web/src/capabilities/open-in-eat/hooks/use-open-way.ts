/** @module 책임: 이 브라우저, 확장의 답, 연결한 적 있는지를 읽어 단추가 할 일(`OpenWay`)을 준다. 아직 확장의 첫 답이 없으면 누른 때에 그 답을 기다려 다시 정한다. */
'use client';

import { useSyncExternalStore } from 'react';

import { useBrowserKind } from '@/entities/extension-support/hooks/use-browser-kind';
import { EXTENSION_STORE_URL } from '@/shared/lib/external-urls';

import {
  lookForExtension,
  seenExtension,
  watchExtension,
  type ExtensionPresence
} from '../utils/extension-presence';
import { openWayOf, type EatNotice, type OpenWay } from '../utils/open-way';
import { useConnectedBefore } from './use-connected-before';

const beforeHydration = (): ExtensionPresence => 'asking';

export function useOpenWay(notice: EatNotice): {
  readonly way: OpenWay;
  readonly settledWay: () => Promise<OpenWay>;
} {
  const browser = useBrowserKind();
  const extension = useSyncExternalStore(watchExtension, seenExtension, beforeHydration);
  const connectedBefore = useConnectedBefore(browser === 'chromium' && extension === 'none');
  const wayWith = (seen: ExtensionPresence) =>
    openWayOf({
      notice,
      browser,
      extension: seen,
      connectedBefore,
      inStore: EXTENSION_STORE_URL !== null
    });
  return {
    way: wayWith(extension),
    settledWay: async () => wayWith(extension === 'asking' ? await lookForExtension() : extension)
  };
}
