/**
 * @module 책임: 도움말의 주소를 모두 소유한다(#1713) — 글마다의 주소, 문제 해결 글 모음, 이미 보낸 옛 주소(`/help#…`, `/guide#…`)가 이어질 새 글. 글 이름은 상태
 * 사전이 정한 이름(`HelpAnchor`, `HELP_GUIDE_ANCHORS`)을 그대로 쓴다. 확장이 여는 이름과 달라지면 확장의 `도움말`이 없는 화면으로 간다.
 */
import type { HelpAnchor, HelpGuideAnchor } from '@eatbid/state-words';

export const HELP_PATH = '/help';
/** 화면에 뜬 글의 답을 모두 모은 화면이다. */
export const HELP_TROUBLE_PATH = '/help/trouble';
/** 첫 화면의 `처음이라면 이 차례로 해요` 자리다. */
export const HELP_START_ID = 'start' satisfies HelpGuideAnchor;

/** 화면에 뜬 글의 답이다. 이름은 상태 사전이 정한다. */
export const HELP_SIGN_SLUGS = [
  'value-not-yet',
  'value-not-offered',
  'eatbid-sign-in',
  'eat-sign-in',
  'eat-open-detail',
  'eatbid-forbidden',
  'eatbid-setup',
  'business-unregistered',
  'business-checking',
  'business-checking-some',
  'business-other-owner',
  'firm-unobserved',
  'value-pass-waiting',
  'value-pass-ending',
  'value-pass-ended'
] as const satisfies readonly HelpAnchor[];

/** 그 밖의 글이다. */
export const HELP_GUIDE_SLUGS = [
  'sign-in-and-register',
  'install',
  'fill-amount',
  'open-panel',
  'value-notices',
  'extend',
  'cancel',
  'other-account'
] as const;

export type HelpArticleSlug = HelpAnchor | (typeof HELP_GUIDE_SLUGS)[number];
export type HelpArticleRoute = `/help/${HelpArticleSlug}`;

export const HELP_ARTICLE_SLUGS: readonly HelpArticleSlug[] = [
  ...HELP_GUIDE_SLUGS,
  ...HELP_SIGN_SLUGS
];

export function buildHelpArticleRoute(slug: HelpArticleSlug): HelpArticleRoute {
  return `/help/${slug}`;
}

export function isHelpArticleSlug(slug: string): slug is HelpArticleSlug {
  return HELP_ARTICLE_SLUGS.some((item) => item === slug);
}

/** 옛 사용 설명서에 남아 있는 사진 번호다. 화면 보는 법 글이 새 도움말에 생기면 지운다. */
export const OLD_GUIDE_STEPS = {
  home: 8,
  work: 9,
  auction: 10,
  openInEat: 11,
  results: 12,
  rank: 13
} as const;
type OldGuideStep = (typeof OLD_GUIDE_STEPS)[keyof typeof OLD_GUIDE_STEPS];

const OLD_GUIDE = '/guide#';
type OldGuideRoute = `${typeof OLD_GUIDE}${OldGuideStep}`;

export function buildOldGuideRoute(step: OldGuideStep): OldGuideRoute {
  return `${OLD_GUIDE}${step}`;
}

type HelpRoute = typeof HELP_PATH | typeof HELP_TROUBLE_PATH | HelpArticleRoute;
/** 도움말 안의 링크가 가는 모든 주소다. */
export type HelpLinkRoute = HelpRoute | OldGuideRoute;

/** 옛 사용 설명서에 남은 글의 주소인지 답한다. */
export function isOldGuideRoute(route: HelpLinkRoute): route is OldGuideRoute {
  return route.startsWith(OLD_GUIDE);
}

/** 옛 도움말이 묶음마다 쓰던 이름이다. 네 묶음은 모두 화면에 뜬 글의 답이었다. */
const OLD_GROUPS = ['values', 'accounts', 'businesses', 'passes'] as const;

/** 한 화면이던 옛 도움말(`/help#이름`)의 이름과 새 주소다. 여기 없는 이름은 첫 화면에 그대로 둔다. */
export const MOVED_HELP_NAMES: readonly (readonly [name: string, route: HelpRoute])[] = [
  ...HELP_ARTICLE_SLUGS.map((slug) => [slug, buildHelpArticleRoute(slug)] as const),
  ...OLD_GROUPS.map((name) => [name, HELP_TROUBLE_PATH] as const)
];

export function movedHelpRoute(hash: string): HelpRoute | null {
  const name = hash.replace(/^#/, '');
  return MOVED_HELP_NAMES.find(([old]) => old === name)?.[1] ?? null;
}

/** 옛 사용 설명서의 사진 번호와 새 글이다. 글 안의 자리는 그 단계의 이름이다. */
const MOVED_GUIDE_STEPS: Readonly<Record<string, HelpArticleSlug>> = {
  '1': 'sign-in-and-register',
  '2': 'sign-in-and-register',
  '3': 'install',
  '4': 'install',
  '5': 'fill-amount',
  '6': 'fill-amount',
  '7': 'fill-amount'
};

/** 옛 사용 설명서 끝의 `화면에 이 문구가 나오면` 자리다. */
const OLD_GUIDE_STUCK = 'stuck';

/** 옛 사용 설명서(`/guide`)를 연 주소가 갈 새 글이다. 아직 옮기지 않은 번호면 null이고, 번호가 없으면 도움말 첫 화면이다. */
export function movedGuideRoute(hash: string): HelpRoute | null {
  const no = hash.replace(/^#/, '');
  if (no === OLD_GUIDE_STUCK) return HELP_TROUBLE_PATH;
  if (Object.values(OLD_GUIDE_STEPS).some((step) => String(step) === no)) return null;
  const slug = MOVED_GUIDE_STEPS[no];
  return slug === undefined ? HELP_PATH : buildHelpArticleRoute(slug);
}
