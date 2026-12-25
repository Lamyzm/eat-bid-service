/** @module 책임: 이 브라우저, 확장의 답, 연결한 적 있는지를 읽어 단추가 할 일(`OpenWay`)을 준다. 아직 확장의 첫 답이 없으면 누른 때에 그 답을 기다려 다시 정한다. */
'use client';

import { useBrowserKind } from '@/entities/extension-support/hooks/use-browser-kind';
import { EXTENSION_STORE_URL } from '@/shared/lib/external-urls';

import { openWayOf, type EatNotice, type OpenWay } from '../utils/open-way';
import type { ExtensionPresence } from '../utils/site-extension';
import { useConnectedBefore } from './use-connected-before';
import { lookForExtension, useExtensionPresence } from './use-extension-presence';

export function useOpenWay(notice: EatNotice): {
  readonly way: OpenWay;
  readonly settledWay: () => Promise<OpenWay>;
} {
  const browser = useBrowserKind();
  const extension = useExtensionPresence();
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
