import type { NextConfig } from 'next';
import { withSentryConfig } from '@sentry/nextjs';
import { createApiRewrites } from './config/api-rewrites';
import { createLandingRewrites } from './config/landing-rewrites';
import { createSecurityHeaders } from './config/security-headers';
import { DEVELOPMENT_API_ORIGIN } from './src/api/_transport/api-origin';

// 기반 설정은 plugin wrapper보다 먼저 선언해 framework option의 권위를 한 곳에 둔다.
const baseConfig: NextConfig = {
  // Next 개발 서버가 한국어 프로젝트 규칙 파일에 영문 안내를 자동 주입하지 못하게 한다.
  agentRules: false,
  typedRoutes: true,
  reactCompiler: {
    compilationMode: 'annotation'
  },
  rewrites: async () => ({
    // `/`에는 화면이 있으므로 화면을 찾기 전에 넘겨야 한다.
    beforeFiles: createLandingRewrites(),
    afterFiles: createApiRewrites({
      nodeEnv: process.env.NODE_ENV,
      apiUrl: process.env.API_URL ?? DEVELOPMENT_API_ORIGIN
    }),
    fallback: []
  }),
  // 보안 머리는 화면·정적 파일·metadata 응답 모두에 붙인다(#486). `/api/**`는 Nest가 자기 머리를 붙인다.
  headers: async () => [
    { source: '/:path*', headers: createSecurityHeaders({ nodeEnv: process.env.NODE_ENV }) }
  ],
  // 옛 시장 자리 화면은 운영 영역의 고객 목록이 대신한다(admin-area §4). 북마크·옛 알림 링크가 404에 닿지 않게 돌려보낸다.
  redirects: async () => [
    { source: '/seats', destination: '/admin/customers', permanent: true },
    // 옛 결과(`/today`)는 걷고 새 결과(`/results`)로 옮겼다(#925). 옛 즐겨찾기와 메뉴(N1이 바꾸기 전)를 살린다.
    { source: '/today', destination: '/results', permanent: true },
    // 옛 심화 분석 탭은 걷었다(#1509, PDR-0035). 지역을 고른 주소(`/analysis?r=<id>`)만 지역 상세로 가고 나머지는 홈이다. 위의 줄이 먼저
    // 맞으므로 순서를 바꾸지 않는다. query는 Next가 그대로 넘겨 기간(`period`)이 이어진다.
    {
      source: '/analysis',
      has: [{ type: 'query', key: 'r', value: '(?<areaId>[1-9]\\d{0,19})' }],
      destination: '/analysis/areas/:areaId',
      permanent: true
    },
    { source: '/analysis', destination: '/home', permanent: true },
    { source: '/analysis/national', destination: '/home', permanent: true },
    { source: '/analysis/today', destination: '/home', permanent: true },
    // 옛 하한선 자리(#928)가 가던 심화 분석이 없어져 곧장 홈으로 보낸다.
    { source: '/floor', destination: '/home', permanent: true },
    // 옛 설정(`/setup`)은 내 계정 사업장 탭(`/account`)으로 옮겼다(#317). 확장 패널의 `사이트에서 사업장 등록`이 여는 `/setup#business-number=…`와
    // 로그인 뒤 복귀 query(`?next=`)도 이 redirect가 그대로 넘긴다 — 조각(hash)은 브라우저가 redirect 뒤에도 남긴다.
    { source: '/setup', destination: '/account', permanent: true }
  ],
  // ADR 0028: canonical route는 static shell + Suspense streaming이며 legacy dashboard와 /s/[token]만 instant=false로 제외한다.
  cacheComponents: true,
  experimental: {
    // 질의가 달라지는 전환(기간·모집단·품목·pages)에서 되돌아올 때 방금 본 화면을 다시 받지 않게 client
    // router cache에 짧은 수명을 준다. 30초는 사용자가 조건을 견주는 왕복은 덮으면서, 개찰·명단처럼 분
    // 단위로 바뀌는 사실이 오래 묵지 않는 길이다.
    //
    // `static`은 메뉴 링크가 미리 받아 둔 화면 틀(static shell과 loading 경계)을 다시 쓰는 시간이다. 기본 5분이 지나면 누를
    // 때 틀부터 서버에서 다시 받아야 해서, 운영에서 한 화면을 몇 분 본 뒤 메뉴를 누르면 0.7초 동안 화면이 그대로 멈췄다(#366
    // 실측: 막 연 탭 23ms, 6분 둔 탭 702ms). 틀에는 사용자 자료가 없다 — 세션·자료 조회는 모두 Suspense 안 loader가 한다
    // (ADR 0028). 그래서 틀을 오래 둬도 낡은 숫자를 보이지 않고, 배포가 바뀌면 Next가 build id로 알아채 새로 받는다.
    staleTimes: { dynamic: 30, static: 3600 }
  },
  output: process.env.BUILD_STANDALONE === 'true' ? 'standalone' : undefined,
  // client-safe 계약 subpath는 dist 선행 build 없이 workspace source를 직접 추적한다.
  transpilePackages: ['@eatbid/contracts', 'geist'],
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production'
  }
};

let configWithPlugins = baseConfig;

// local 환경에서 Sentry가 꺼져 있어도 같은 기반 Next 설정을 사용한다.
if (!process.env.NEXT_PUBLIC_SENTRY_DISABLED) {
  configWithPlugins = withSentryConfig(configWithPlugins, {
    org: process.env.NEXT_PUBLIC_SENTRY_ORG,
    project: process.env.NEXT_PUBLIC_SENTRY_PROJECT,
    // source map upload log는 CI에서만 출력한다.
    silent: !process.env.CI,

    // stack trace 가독성을 위해 더 넓은 source map을 올리며 build 비용 증가는 허용한다.
    widenClientFileUpload: true,

    // ad blocker 영향을 줄이기 위해 browser request를 Next.js rewrite로 전달한다.
    tunnelRoute: '/monitoring',

    // application telemetry와 무관한 Sentry 자체 telemetry는 전송하지 않는다.
    telemetry: false,

    // Sentry v10부터 component annotation과 tree shake 설정은 webpack namespace에 있다.
    webpack: {
      reactComponentAnnotation: {
        enabled: true
      },
      treeshake: {
        removeDebugLogging: true
      }
    },

    // org/project가 없으면 잘못된 destination으로 source map을 올리지 않는다.
    sourcemaps: {
      disable: !process.env.NEXT_PUBLIC_SENTRY_ORG || !process.env.NEXT_PUBLIC_SENTRY_PROJECT
    }
  });
}

const nextConfig = configWithPlugins;
export default nextConfig;
