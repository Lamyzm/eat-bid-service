/**
 * @module 책임: Cloudflare 무료 요금제에서 사이트(origin)가 응답하지 못할 때 점검 화면을 대신 내는 Worker다(#486).
 *
 * 무료 요금제에는 Custom Errors가 없다(https://developers.cloudflare.com/rules/custom-errors/ "available to all paid plans").
 * 그래서 eatbid.net/* 경로에 이 Worker를 걸어 origin 요청을 그대로 넘기고, 연결 실패나 Cloudflare 터널 오류(502·503·504·
 * 520~530)일 때만 점검 화면을 503으로 돌려준다. `/api/**`는 화면이 아니라 JSON 계약이라 손대지 않고 원래 응답을 넘긴다.
 * 점검 화면은 같은 폴더의 maintenance.html이며 wrangler가 `.html`을 text 모듈로 묶는다(wrangler.toml의 rules).
 */
import MAINTENANCE_HTML from './maintenance.html';

const ORIGIN_DOWN = new Set([502, 503, 504, 520, 521, 522, 523, 524, 525, 526, 527, 530]);

function maintenance() {
  return new Response(MAINTENANCE_HTML, {
    status: 503,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      // 검색엔진이 점검 화면을 사이트 내용으로 담지 않고 다시 오게 한다.
      'retry-after': '120'
    }
  });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const isScreen = request.method === 'GET' && !url.pathname.startsWith('/api/');
    try {
      const response = await fetch(request);
      if (isScreen && ORIGIN_DOWN.has(response.status)) return maintenance();
      return response;
    } catch (error) {
      if (isScreen) return maintenance();
      throw error;
    }
  }
};
