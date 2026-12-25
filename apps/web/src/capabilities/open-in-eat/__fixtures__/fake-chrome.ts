/** 크롬이 웹 페이지에 주는 통로의 대역이다. 확장이 답하는 꼴과 답하지 않는 꼴을 실제 크롬과 같게 흉내 낸다. */
import type { SiteExtensionRequest } from '@eatbid/contracts/site-extension';

type Reply = unknown;
/** `answer`가 `undefined`를 주면 받는 확장이 없는 때다. 크롬은 그때 `lastError`를 채우고 빈 답을 준다. */
export type Answer = (message: SiteExtensionRequest) => Reply | Promise<Reply>;

const target = globalThis as { chrome?: unknown };
const before = Object.getOwnPropertyDescriptor(globalThis, 'chrome');

export const READY = { version: '9.9.9', can: ['open-notice'] };
export const OLD = { version: '0.1.0', can: [] };

/** 확장을 싣는다. 확장이 받은 말을 차례로 돌려준다. */
export function installExtension(answer: Answer): { readonly heard: SiteExtensionRequest[] } {
  const heard: SiteExtensionRequest[] = [];
  const runtime = {
    lastError: undefined as unknown,
    sendMessage(_id: string, message: SiteExtensionRequest, done: (reply: Reply) => void) {
      heard.push(message);
      void Promise.resolve(answer(message)).then((reply) => {
        runtime.lastError = reply === undefined ? { message: '받는 쪽이 없다' } : undefined;
        done(reply);
        runtime.lastError = undefined;
      });
    }
  };
  target.chrome = { runtime };
  return { heard };
}

/** 확장이 하나도 없는 크롬이다. `chrome`은 있지만 `runtime`이 없다. */
export function noExtension(): void {
  target.chrome = {};
}

export function restoreChrome(): void {
  if (before === undefined) delete target.chrome;
  else Object.defineProperty(globalThis, 'chrome', before);
}
