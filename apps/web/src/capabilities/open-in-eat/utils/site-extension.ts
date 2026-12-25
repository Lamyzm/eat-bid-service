/**
 * @module 책임: 이 페이지에서 eatbid 크롬 확장에 말을 걸고 답을 읽는다(ADR 0143). 물음은 둘뿐이다: 확장이 있는지, 그 공고를 eaT에서 열어 달라.
 * 답이 오지 않는 까닭(확장 없음, 옛 버전, 크롬이 확장을 멈춤)은 서로 가르지 않는다. 화면이 할 일이 같다.
 */
import {
  extensionPresenceReplySchema,
  OPEN_NOTICE_CAPABILITY,
  openNoticeReplySchema,
  type SiteExtensionRequest
} from '@eatbid/contracts/site-extension';

import { EXTENSION_ID } from '@/shared/lib/external-urls';

/** 확장이 준 답이다. `old`는 확장이 있지만 공고를 여는 일을 아직 모르는 버전이다. */
export type ExtensionAnswer = 'none' | 'old' | 'ready';

/** `asking`은 아직 첫 답이 없는 때다. */
export type ExtensionPresence = 'asking' | ExtensionAnswer;

/** 크롬이 웹 페이지에 주는 통로다. 이 사이트를 받겠다고 한 확장이 하나라도 있을 때만 생기고, 확장을 더하면 새로고침 없이 생긴다. */
interface SiteRuntime {
  readonly lastError?: unknown;
  sendMessage(
    extensionId: string,
    message: SiteExtensionRequest,
    done: (reply: unknown) => void
  ): void;
}

function siteRuntime(): SiteRuntime | undefined {
  return (globalThis as { readonly chrome?: { readonly runtime?: SiteRuntime } }).chrome?.runtime;
}

/** 답이 없으면 `undefined`다. `lastError`를 읽지 않으면 크롬이 확장 없는 PC의 콘솔에 오류를 남긴다. */
function ask(message: SiteExtensionRequest): Promise<unknown> {
  return new Promise((resolve) => {
    const runtime = siteRuntime();
    if (runtime?.sendMessage === undefined) return resolve(undefined);
    try {
      runtime.sendMessage(EXTENSION_ID, message, (reply) =>
        resolve(runtime.lastError === undefined ? reply : undefined)
      );
    } catch {
      resolve(undefined);
    }
  });
}

export async function askExtension(): Promise<ExtensionAnswer> {
  const reply = extensionPresenceReplySchema.safeParse(await ask({ type: 'eatbid:presence' }));
  if (!reply.success) return 'none';
  return reply.data.can.includes(OPEN_NOTICE_CAPABILITY) ? 'ready' : 'old';
}

/** 그 공고가 eaT 화면에 떴는가다. eaT를 새로 여는 때는 답이 1분 넘게 걸릴 수 있다. */
export async function openNoticeInEat(externalBidId: string): Promise<boolean> {
  const reply = openNoticeReplySchema.safeParse(
    await ask({ type: 'eatbid:open-notice', externalBidId })
  );
  return reply.success && reply.data.ok;
}
