/**
 * @module 책임: 지원 하한(ADR 0126)보다 오래된 브라우저를 앱 코드보다 먼저 기능으로 가려, 깨진 화면 대신 안내 한 장을 그리는 inline
 * script 글을 소유한다. 하한에서 요구하는 기능이나 안내 문장이 바뀌면 함께 바뀐다(#1115).
 */
import { BRAND_MARK_COLORS, META_THEME_COLORS } from '@/shell/theme/meta-theme-color';
import { CHROME_UPDATE_HELP_URL } from '@/shared/lib/external-urls';

/** 안내 한 장의 문장이다. 브라우저 이름을 못 읽으면 `unknownBrowser`를 쓴다. */
export const OLD_BROWSER_COPY = {
  title: '이 브라우저로는 eatbid를 쓸 수 없어요',
  /** `{browser}` 자리에 `Chrome 96`처럼 이름과 판이 들어간다. 조사가 판 번호에 매이지 않게 `버전은`으로 받는다. */
  knownBrowser: '{browser} 버전은 더 이상 지원하지 않아요.',
  unknownBrowser: '쓰고 계신 브라우저 버전은 더 이상 지원하지 않아요.',
  update: 'Chrome을 최신 버전으로 업데이트해 주세요.',
  windows: '업데이트가 안 되면 Windows 10 이상 컴퓨터에서 열어 주세요.',
  action: 'Chrome 업데이트하기'
} as const;

// 판정은 user agent가 아니라 우리 번들이 실제로 쓰는 내장 기능으로 한다. 하한(Chrome 109)이 가진 것 가운데 가장 늦게 들어온 것들이라
// (findLast 97, structuredClone 98), 이것이 없으면 번들 어딘가에서 반드시 멈춘다. ES2023 배열 복사 메서드는 polyfill이 메우므로 묻지 않는다.
const FEATURE_TEST = [
  "typeof structuredClone==='function'",
  "typeof Array.prototype.findLast==='function'",
  "typeof Array.prototype.at==='function'",
  "typeof Object.hasOwn==='function'"
].join('&&');

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// CSS 파일을 받기 전에 문서를 갈아 끼우므로 테마 변수를 쓸 수 없다. 그래서 색 거울(meta-theme-color)의 밝게 색을 직접 쓴다.
function noticeBody(): string {
  const panel = `max-width:28rem;margin:15vh auto 0;padding:2rem;border-radius:1rem;background:${BRAND_MARK_COLORS.panel}`;
  const button = `display:inline-block;margin-top:1.5rem;padding:0.75rem 1.25rem;border-radius:0.75rem;background:${BRAND_MARK_COLORS.brand};color:${BRAND_MARK_COLORS.onBrand};font-weight:600;text-decoration:none`;
  return (
    `<body style="margin:0;padding:0 1rem;background:${META_THEME_COLORS.light};color:${BRAND_MARK_COLORS.ink};font-family:'Malgun Gothic',sans-serif;line-height:1.6">` +
    `<main id="old-browser-notice" style="${panel}">` +
    `<h1 style="margin:0 0 1rem;font-size:1.375rem;line-height:1.4">${escapeHtml(OLD_BROWSER_COPY.title)}</h1>` +
    `<p id="old-browser-line" style="margin:0 0 0.5rem"></p>` +
    `<p style="margin:0 0 0.5rem">${escapeHtml(OLD_BROWSER_COPY.update)}</p>` +
    `<p style="margin:0">${escapeHtml(OLD_BROWSER_COPY.windows)}</p>` +
    `<a href="${CHROME_UPDATE_HELP_URL}" target="_blank" rel="noopener noreferrer" style="${button}">${escapeHtml(OLD_BROWSER_COPY.action)}</a>` +
    `</main></body>`
  );
}

/**
 * root layout `<head>` 맨 앞에 싣는 script 글이다. 오래된 브라우저도 읽어야 하므로 ES5 문법만 쓴다. 기능이 모자라면 남은 받기를
 * 멈추고(번들이 돌아 "문제가 생겼어요"로 덮지 않게) 문서를 안내 한 장으로 바꾼다. 브라우저 이름은 안내 문장에만 쓴다.
 */
export function buildOldBrowserGuardScript(): string {
  const head =
    `<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<title>${escapeHtml(OLD_BROWSER_COPY.title)}</title></head>`;
  return [
    '(function(){',
    `try{if(${FEATURE_TEST})return;}catch(e){}`,
    'var u=navigator.userAgent,m=/Edg\\/(\\d+)/.exec(u),n=null;',
    "if(m)n='Edge '+m[1];else if((m=/Chrome\\/(\\d+)/.exec(u)))n='Chrome '+m[1];else if((m=/Firefox\\/(\\d+)/.exec(u)))n='Firefox '+m[1];",
    "else if((m=/Version\\/(\\d+)[^ ]* .*Safari/.exec(u)))n='Safari '+m[1];",
    `var known=${JSON.stringify(OLD_BROWSER_COPY.knownBrowser)},unknown=${JSON.stringify(OLD_BROWSER_COPY.unknownBrowser)};`,
    'var line=n?known.replace("{browser}",n):unknown;',
    'try{window.stop();}catch(e){}',
    `document.documentElement.innerHTML=${JSON.stringify(head + noticeBody())};`,
    "var p=document.getElementById('old-browser-line');if(p)p.textContent=line;",
    '})();'
  ].join('');
}
