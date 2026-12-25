/**
 * @module 책임: eatbid 사이트와 크롬 확장이 크롬의 `externally_connectable` 통로로 주고받는 물음 둘과 답의 모양을 소유한다(ADR 0143).
 *
 * 두 배포 단위의 버전은 따로 오른다. 사이트는 배포 즉시, 확장은 스토어 심사 뒤에 바뀐다. 그래서 확장이 받는 물음은 strict로 좁게 받고,
 * 사이트가 받는 답은 모르는 칸과 모르는 까닭을 견딘다.
 */
import { z } from "zod";

import { extensionVersionTextSchema } from "../atoms/extension-version";

/**
 * eaT 공고 id(`elctrnBidId`)다. 우리 응답의 `externalBidId`와 같은 값이고 숫자만 받는다. 이 글자가 eaT 화면의 조회 인자로 들어가므로 숫자
 * 밖의 글자는 확장이 받는 자리에서 끊는다. 공고를 가리키는 데만 쓰고 우리 쪽 정체성으로 쓰지 않는다(AGENTS 2).
 */
export const eatNoticeIdSchema = z.string()
  .regex(/^[1-9][0-9]{0,11}$/)
  .meta({ id: "EatNoticeId", description: "Numeric eaT notice identifier accepted by the site-to-extension channel.", example: "900000000001" });

/** 사이트가 묻는 둘이다. 확장이 있는지·무엇을 할 수 있는지와, 그 공고를 eaT에서 열어 달라는 부탁뿐이다. */
export const siteExtensionRequestSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("eatbid:presence") }),
  z.strictObject({ type: z.literal("eatbid:open-notice"), externalBidId: eatNoticeIdSchema }),
]);

/** 확장이 할 수 있는 일이다. 사이트는 버전을 견주지 않고 이 목록에서 찾는다. 옛 확장은 없는 일을 목록에 싣지 않는다. */
export const OPEN_NOTICE_CAPABILITY = "open-notice";

export const extensionPresenceReplySchema = z.object({
  version: extensionVersionTextSchema,
  can: z.array(z.string().min(1).max(64)).max(32),
});

/**
 * 열지 못한 까닭이다. 로그인했는지, 어떤 화면이 떠 있었는지 같은 eaT 사정은 싣지 않는다.
 * - `bad-request`: 물음의 모양이나 공고 id가 어긋나 eaT를 건드리지 않았다.
 * - `eat-not-ready`: eaT가 시간 안에 준비되지 않았거나 그 탭이 닫혔다.
 * - `not-shown`: eaT에 그 공고를 부탁했지만 그 공고가 화면에 뜨지 않았다(없는 공고 포함).
 * 새 확장이 까닭을 더해도 옛 사이트 탭은 `not-shown`으로 읽는다. 사이트가 할 일은 어느 쪽이든 같다.
 * 크롬이 도중에 확장을 멈추면 답이 오지 않고 `sendMessage`가 거절된다. 사이트는 그때도 못 연 것으로 다룬다. 답은 길면 75초쯤 걸린다.
 */
export const openNoticeFailureSchema = z.enum(["bad-request", "eat-not-ready", "not-shown"]);

export const openNoticeReplySchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), reason: openNoticeFailureSchema.catch("not-shown") }),
]);

export type SiteExtensionRequest = z.infer<typeof siteExtensionRequestSchema>;
export type ExtensionPresenceReply = z.infer<typeof extensionPresenceReplySchema>;
export type OpenNoticeFailure = z.infer<typeof openNoticeFailureSchema>;
export type OpenNoticeReply = z.infer<typeof openNoticeReplySchema>;
