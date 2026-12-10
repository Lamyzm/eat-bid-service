/**
 * @module 책임: 화면 주소와 바깥 주소의 "주인 한 곳" 판정(`route-hand-join`·`external-url-literal`)을 소유한다(#570, 사장님 예시
 * "URL은 한 곳"). 화면 주소의 권위는 `app/` file-system과 typed route라 전체 ROUTES 표는 두지 않고(apps/web AGENTS.md), 손으로 잇는
 * 동적·query 주소와 바깥 주소만 한 곳으로 모은다.
 */

/*
 * 문법 검사다. 막는 것은 `/`로 시작하는 template literal에 값을 끼운 것과 `'/x/' + 값` 이음, 그리고 `http(s)://`로 시작하는 문자열·
 * template literal이다. 흔한 꼴을 막는 울타리이지 증명이 아니다. 보지 않는 것:
 * - 타입 자리(`` `/auctions/${string}` `` 타입)와 주석
 * - 이름 붙인 접두사(`P + id`), 괄호로 감싼 접두사, `concat`·`join`, 머리가 빈 template(`` `${base}/x` ``): 리뷰가 지킨다
 * - 자산 확장자가 붙은 정적 자산 경로(`` `/images/${name}.png` ``)와 `/ 12건` 같은 화면 글자: 화면 주소가 아니다
 * - XML 이름공간(`xmlns` 속성, SVG·XLink·MathML·XHTML 이름공간 주소)과 JSON-LD 어휘 `https://schema.org/…`: 찾아가는 주소가 아니라 식별자다
 * - 문자열 중간의 주소, JSX 본문 글자의 주소, `//host`·`ws(s)://`
 */
import ts from "typescript";

/**
 * 동적·query 화면 주소를 만들 수 있는 자리.
 * - `src/routing/`의 builder
 * - segment의 검색 주소 builder(`app/<화면>/…/_utils/*-search.ts`). 다른 화면은 이 파일을 import할 수 없으므로(`route-private`)
 *   다른 화면으로 가는 주소는 query를 담아도 `src/routing/`이 맡는다. 모든 화면이 부를 수 있는 root `app/_utils`는 두 번째
 *   routing 자리가 되므로 넣지 않는다.
 * - `shell/auth/return-path.ts`: 로그인·설정 복귀 주소의 builder다. 복귀 경로를 판정한 그 자리에서 다시 이어야 판정을 건너뛴
 *   주소가 생기지 않으므로 routing으로 옮기지 않는다.
 */
const ROUTE_BUILDER =
  /^apps\/web\/src\/(?:routing\/[^/]+\.ts|app\/.+\/_utils\/[^/]+-search\.ts|shell\/auth\/return-path\.ts)$/;

/** 바깥 주소의 주인. 운영 도메인·Problem type 이름이 여기 있다. */
export const EXTERNAL_URL_OWNER = "apps/web/src/shared/lib/external-urls.ts";

/**
 * 개발용 API origin만 transport의 origin 파일이 가진다. `next.config.ts`가 읽는 import 그래프라 `@/` 별칭을 쓸 수 없어서다
 * (Next 설정 변환이 별칭을 잘못 푼다). 이 둘 말고 주인을 늘리지 않는다.
 */
const EXTERNAL_URL_OWNERS = new Set([EXTERNAL_URL_OWNER, "apps/web/src/api/_transport/api-origin.ts"]);

/** RFC 2606의 `.invalid`는 URL 분석용 가짜 기준 주소라 바깥 주소가 아니다(`new URL(path, 'http://x.invalid')`). */
const PLACEHOLDER_URL = /^https?:\/\/[^/]*\.invalid(?:[/:]|$)/;

/** `/` 다음이 공백이면 `/ 12건` 같은 화면 글자다. */
function startsAsScreenPath(text) {
  return text.startsWith("/") && !text.startsWith("//") && !text.startsWith("/ ");
}

/** 경로 부분(첫 `?` 앞)이 `.png`·`.svg` 같은 자산 확장자로 끝나면 `public/` 자산 경로다. query 조각의 확장자는 보지 않는다. */
const ASSET_EXTENSION = /\.(?:png|jpe?g|gif|webp|avif|svg|ico|json|txt|xml|webmanifest|woff2?|pdf)$/i;

function isAssetPath(node) {
  const pieces = [node.head.text, ...node.templateSpans.map((span) => span.literal.text)];
  return ASSET_EXTENSION.test(pieces.join("\u0000").split("?")[0]);
}

/** 화면 주소를 손으로 이었으면 그 노드를 돌려준다. */
export function routeHandJoinFinding(node, displayPath) {
  if (ROUTE_BUILDER.test(displayPath)) return undefined;
  if (
    ts.isTemplateExpression(node) &&
    startsAsScreenPath(node.head.text) &&
    !isAssetPath(node)
  ) {
    return { node, what: `\`${node.head.text}…\`` };
  }
  if (
    ts.isBinaryExpression(node) &&
    node.operatorToken.kind === ts.SyntaxKind.PlusToken &&
    ts.isStringLiteralLike(node.left) &&
    startsAsScreenPath(node.left.text) &&
    !ts.isStringLiteralLike(node.right)
  ) {
    return { node, what: `'${node.left.text}' + …` };
  }
  return undefined;
}

function literalText(node) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isTemplateExpression(node)) return node.head.text;
  return undefined;
}

/** 찾아가지 않는 식별자 주소: XML 이름공간(SVG·XLink·MathML·XHTML)과 JSON-LD 어휘(`https://schema.org/InStock` 포함). */
const IDENTIFIER_URL =
  /^(?:https?:\/\/www\.w3\.org\/(?:2000\/svg|1999\/xlink|1998\/Math\/MathML|1999\/xhtml)$|https?:\/\/schema\.org(?:\/[A-Za-z]*)?$)/i;

function isNamespaceAttribute(node) {
  return ts.isJsxAttribute(node.parent) && /^xmlns(?:$|:)/.test(node.parent.name.getText());
}

/** 바깥 주소를 주인 파일 밖에 적었으면 그 노드를 돌려준다. import 경로 같은 모듈 지정자는 보지 않는다. */
export function externalUrlFinding(node, displayPath) {
  if (EXTERNAL_URL_OWNERS.has(displayPath)) return undefined;
  const text = literalText(node);
  if (text === undefined || !/^https?:\/\//i.test(text) || PLACEHOLDER_URL.test(text)) return undefined;
  if (IDENTIFIER_URL.test(text) || isNamespaceAttribute(node)) return undefined;
  if (ts.isImportDeclaration(node.parent) || ts.isExportDeclaration(node.parent)) return undefined;
  return { node, what: text.length > 48 ? `${text.slice(0, 48)}…` : text };
}
