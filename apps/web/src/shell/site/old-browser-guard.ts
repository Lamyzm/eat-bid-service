/**
 * @module 책임: 지원 하한(ADR 0126)보다 오래된 브라우저를 앱 코드보다 먼저 기능으로 가려, 깨진 화면 대신 안내 한 장을 그리는 inline
 * script 글을 소유한다. 하한에서 요구하는 기능이나 안내 문장이 바뀌면 함께 바뀐다(#1115).
 */
import { BRAND_MARK_COLORS, META_THEME_COLORS } from '@/shell/theme/meta-theme-color';
import { CHROME_DOWNLOAD_URL } from '@/shared/lib/external-urls';

/** 안내 한 장의 문장이다. 브라우저 이름을 못 읽으면 `unknownBrowser`를 쓴다. */
export const OLD_BROWSER_COPY = {
  title: '이 브라우저로는 eatbid를 쓸 수 없어요',
  /** `{browser}` 자리에 `크롬 96`처럼 이름과 판이 들어간다. 조사가 판 번호에 매이지 않게 `버전은`으로 받는다. */
  knownBrowser: '{browser} 버전은 더 이상 지원하지 않아요.',
  unknownBrowser: '지금 쓰시는 브라우저는 더 이상 지원하지 않아요.',
  /** 크롬일 때 할 일이다. 다른 브라우저는 `updateOther`를 쓴다 — 사파리·파이어폭스에 크롬 업데이트를 할 일로 주지 않는다. */
  update: '크롬을 최신 버전으로 업데이트해 주세요.',
  updateOther: '브라우저를 최신 버전으로 업데이트해 주세요.',
  windows: '업데이트가 안 되면 Windows 10 이상 컴퓨터에서 열어 주세요.',
  action: '크롬 받기'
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
  const panel = `display:block;max-width:28rem;margin:15vh auto 0;padding:2rem;border-radius:1rem;background:${BRAND_MARK_COLORS.panel}`;
  const button = `display:inline-block;margin-top:1.5rem;padding:0.75rem 1.25rem;border-radius:0.75rem;background:${BRAND_MARK_COLORS.brand};color:${BRAND_MARK_COLORS.onBrand};font-weight:600;text-decoration:none`;
  return (
    `<body style="margin:0;padding:0 1rem;background:${META_THEME_COLORS.light};color:${BRAND_MARK_COLORS.ink};font-family:'Malgun Gothic',sans-serif;line-height:1.6;word-break:keep-all">` +
    `<main id="old-browser-notice" style="${panel}">` +
    `<h1 style="margin:0 0 1rem;font-size:1.375rem;line-height:1.4">${escapeHtml(OLD_BROWSER_COPY.title)}</h1>` +
    `<p id="old-browser-line" style="margin:0 0 0.5rem"></p>` +
    `<p id="old-browser-update" style="margin:0 0 0.5rem"></p>` +
    `<p style="margin:0">${escapeHtml(OLD_BROWSER_COPY.windows)}</p>` +
    `<a href="${CHROME_DOWNLOAD_URL}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(OLD_BROWSER_COPY.action)} (새 탭)" style="${button}">${escapeHtml(OLD_BROWSER_COPY.action)}</a>` +
    `</main></body>`
  );
}

/**
 * script 안에 둘 JS 문자열 글자다. HTML을 그대로 담으면 `</head>`·`</script>` 같은 글자가 생기는데, Next는 응답 HTML의 첫 `</head>` 앞에
 * 자기 script를 끼우고 브라우저는 `</script>`에서 script를 끊는다. 그래서 `<`를 모두 `\u003c`로 적어 script 안에 태그 모양이 없게 한다.
 */
function jsString(text: string): string {
  return JSON.stringify(text).replace(/</g, '\\u003c');
}

/**
 * root layout `<head>`의 첫 사용자 script로 싣는 글이다. React가 stylesheet·async 번들 script를 그 앞으로 끌어올리므로 문서의 맨 앞은
 * 아니다 — 그래서 캐시에서 번들이 먼저 돌 수 있는 재방문도 실제 옛 크롬으로 확인한다(ADR 0126 결정 5). 오래된 브라우저도 읽어야 하므로
 * ES5 문법만 쓴다. 기능이 모자라면 남은 받기를 멈추고 문서를 안내 한 장으로 바꾼다. 브라우저 이름은 안내 문장과 할 일을 고르는 데만 쓴다.
 */
export function buildOldBrowserGuardScript(): string {
  const head =
    `<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<title>${escapeHtml(OLD_BROWSER_COPY.title)}</title></head>`;
  return [
    '(function(){',
    `try{if(${FEATURE_TEST})return;}catch(e){}`,
    'var u=navigator.userAgent,m=/Edg\\/(\\d+)/.exec(u),n=null;',
    "if(m)n='엣지 '+m[1];else if((m=/Chrome\\/(\\d+)/.exec(u)))n='크롬 '+m[1];else if((m=/Firefox\\/(\\d+)/.exec(u)))n='파이어폭스 '+m[1];",
    "else if((m=/Version\\/(\\d+)[^ ]* .*Safari/.exec(u)))n='사파리 '+m[1];",
    `var known=${jsString(OLD_BROWSER_COPY.knownBrowser)},unknown=${jsString(OLD_BROWSER_COPY.unknownBrowser)};`,
    'var line=n?known.replace("{browser}",n):unknown;',
    `var todo=n&&n.indexOf('크롬')===0?${jsString(OLD_BROWSER_COPY.update)}:${jsString(OLD_BROWSER_COPY.updateOther)};`,
    'try{window.stop();}catch(e){}',
    // 아주 옛 브라우저(IE9 이하)는 html 요소의 innerHTML을 바꾸지 못하므로 body에라도 넣는다.
    `try{document.documentElement.innerHTML=${jsString(head + noticeBody())};}catch(e){if(document.body)document.body.innerHTML=${jsString(noticeBody().replace(/^<body[^>]*>|<\/body>$/g, ''))};}`,
    "var p=document.getElementById('old-browser-line');if(p)p.textContent=line;",
    "var q=document.getElementById('old-browser-update');if(q)q.textContent=todo;",
    '})();'
  ].join('');
}
