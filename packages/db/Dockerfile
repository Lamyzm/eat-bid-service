FROM node:24.24.0-alpine3.24@sha256:0a86784c21bbebb1d901d01fcfb06659da580c0d7e81a712d93e4fa2fb3a89f0 AS build

WORKDIR /workspace
RUN corepack enable && corepack prepare pnpm@10.34.10 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# 루트 package의 prepare가 이 스크립트를 실행하므로 없으면 pnpm install 자체가 죽는다.
# 스크립트는 Git metadata가 없는 이미지 빌드에서 스스로 아무 것도 하지 않는다.
COPY tools/git ./tools/git
COPY packages/domain/package.json packages/domain/package.json
COPY packages/db/package.json packages/db/package.json
RUN pnpm install --frozen-lockfile --filter @eatbid/db...

COPY tsconfig.json ./
COPY packages/domain packages/domain
COPY packages/db packages/db
RUN pnpm --filter @eatbid/db build \
    && pnpm --filter @eatbid/db deploy --prod --legacy /runtime

FROM gcr.io/distroless/nodejs24-debian13:nonroot@sha256:5fdb66b60fd1637afb585b529db7d4a3c58df77d6deecae93e6fb918844497fe AS runtime

ARG GIT_SHA=unknown
LABEL org.opencontainers.image.revision=$GIT_SHA
ENV BUILD_SHA=$GIT_SHA \
    NODE_ENV=production
WORKDIR /app

COPY --from=build --chown=65532:65532 /runtime ./
COPY --from=build --chown=65532:65532 /workspace/packages/db/drizzle ./drizzle

USER 65532:65532

ENTRYPOINT ["/nodejs/bin/node"]
CMD ["dist/migrate.js"]
