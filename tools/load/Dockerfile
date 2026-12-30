# 부하 시험 prepare 단계 이미지(#1016, ADR 0125 결정 5). 로컬 k3d 회차가 `pnpm workflow:load-test`로 빌드해 들인다 — 운영에 올리지 않는다.
# 계획 생성(apps/server/fixtures/load)은 bun과 server 의존성이 필요해 서버 이미지(dist만 담는다)로는 돌지 않는다. 서버 이미지의 build
# 단계와 같은 기반·같은 설치를 쓰고 bun과 tools/load만 더한다.
FROM node:24.24.0-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202

RUN corepack enable && corepack prepare pnpm@10.34.10 --activate && npm install --global bun@1.2.22
WORKDIR /workspace

COPY pnpm-workspace.yaml package.json turbo.json tsconfig.json pnpm-lock.yaml ./
COPY tools/git ./tools/git
COPY packages/domain ./packages/domain
COPY packages/contracts ./packages/contracts
COPY packages/db ./packages/db
COPY apps/server ./apps/server
COPY tools/load ./tools/load

RUN pnpm install --frozen-lockfile --filter @eatbid/server... && pnpm --filter @eatbid/db build
