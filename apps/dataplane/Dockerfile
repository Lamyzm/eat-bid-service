FROM ghcr.io/astral-sh/uv:0.13.17-python3.12-alpine3.23@sha256:40f3e3fbe13b7f3846575d40129a59b00239b632b2230d19f3aec0adf5bfe3d2 AS build

WORKDIR /app
COPY pyproject.toml uv.lock ./
COPY src ./src
RUN uv sync --frozen --no-dev --no-editable

# `learn` 꼴: 학습 맞춤 학습(#284)이 도는 두 번째 이미지 꼴이다(ADR 0076 결정 5). 같은 소스·같은 lockfile에서
# `--target learn`으로 만들고, 기본 의존성에 `learn` 그룹(CPU torch)만 더 깐다. PyTorch는 musl 휠을 내지 않아서
# 이 꼴만 glibc 바탕이다. 기본 꼴(아래 runtime)은 그대로 Alpine이라 수집 파드는 커지지 않는다.
# 기본 빌드(`--target` 없음)는 마지막 단계인 runtime만 만들고 이 두 단계는 건너뛴다.
#
# 실행 바탕은 파이썬이 없는 distroless `cc`(glibc·libstdc++만)이고, 파이썬은 uv가 받는 python-build-standalone을
# 같은 경로로 옮겨 싣는다. 2026-12-06 Trivy v0.73.0으로 잰 결과다:
# - python:3.12-slim-trixie 바탕: HIGH 47건. 전부 고칠 판이 없는 OS 패키지(util-linux·mount·login·ncurses·perl-base·
#   libsqlite3 등)였다.
# - distroless python3-debian13 바탕: HIGH 38건. Debian의 python3.13 패키지 자체와 libexpat·libsqlite3·libuuid가
#   고칠 판 없이 남았다.
# - distroless cc-debian13 바탕: 0건.
# 릴리스 행렬은 HIGH에서 멈추므로(build.yml) 앞의 둘은 server·web 릴리스까지 막는다. cc 바탕에는 셸·`date`도 없다.
# 그래서 이 꼴로 도는 template은 `/bin/sh -ec`가 아니라 exec 형식의 command로 써야 한다(#284).
# standalone 파이썬은 OpenSSL·SQLite·expat을 정적으로 품는다. 그 판은 Trivy가 OS 패키지로 보지 못하므로,
# 파이썬 판을 올리는 일(아래 UV_PYTHON 줄)이 그 라이브러리를 고치는 길이다.
#
# venv의 python은 만든 쪽 인터프리터를 가리키는 symlink다. 실행 바탕에도 같은 경로(/opt/python)로 옮겨야 깨지지 않는다.
FROM debian:trixie-slim@sha256:8aa5a7bf5a1955bddbe7d74fcdd0b91ab30e74362a8b73af672b0481b35b44a0 AS learn_build

COPY --from=ghcr.io/astral-sh/uv:0.13.17@sha256:8378047194bd6f361220fb1a9af9cebb3f348ae967f2c7d5997d47fc3dd64fe9 /uv /usr/local/bin/uv
ENV UV_PYTHON_INSTALL_DIR=/opt/python \
    UV_PYTHON=3.12.14 \
    UV_PYTHON_PREFERENCE=only-managed \
    UV_LINK_MODE=copy
# standalone 파이썬에 딸린 pip(과 그 안에 묶인 urllib3·certifi·msgpack)과 ensurepip를 지운다. 실행에 쓰지 않는데
# Trivy가 그 묶음의 HIGH·CRITICAL을 잡는다(2026-12-06 실측 6건). 의존성 설치는 uv가 한다.
RUN uv python install \
    && rm -rf /opt/python/*/lib/python3.12/site-packages/pip \
        /opt/python/*/lib/python3.12/site-packages/pip-*.dist-info \
        /opt/python/*/lib/python3.12/ensurepip \
        /opt/python/*/bin/pip*
WORKDIR /app
COPY pyproject.toml uv.lock ./
COPY src ./src
RUN uv sync --frozen --no-dev --group learn --no-editable

FROM gcr.io/distroless/cc-debian13:nonroot@sha256:147226966a55b5d45e282d5c504872f2b0abcc2ef2a3a7eba44f8e175f872bdd AS learn

ARG GIT_SHA=unknown
LABEL org.opencontainers.image.revision=$GIT_SHA
# torch는 옵티마이저를 만들 때 `torch._dynamo`를 적재하며 캐시 폴더 이름에 `getpass.getuser()`를 쓴다. distroless의 passwd에는
# uid 1001이 없어 `KeyError: getpwuid()`로 학습이 시작도 못 한다(#284, 2026-12-10 learn 이미지 실측). 캐시 폴더를 정해 두면 그 호출을 건너뛴다.
ENV BUILD_SHA=$GIT_SHA \
    PATH="/app/.venv/bin:$PATH" \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    TORCHINDUCTOR_CACHE_DIR=/tmp/torchinductor
WORKDIR /app

COPY --from=learn_build /opt/python /opt/python
# 기본 꼴과 같은 uid·gid 1001로 둔다. distroless에는 useradd가 없어 숫자로만 적는다.
COPY --from=learn_build --chown=1001:1001 /app/.venv ./.venv

USER 1001:1001
ENTRYPOINT ["eatbid"]

FROM python:3.12-alpine3.23@sha256:9a7b46da82fe49a9118e0aa7e35ac3b831aa53ad4f4ebf3e16654732bc958a62 AS runtime

ARG GIT_SHA=unknown
LABEL org.opencontainers.image.revision=$GIT_SHA
ENV BUILD_SHA=$GIT_SHA \
    PATH="/app/.venv/bin:$PATH" \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1
WORKDIR /app

RUN apk upgrade --no-cache \
    && addgroup -S -g 1001 eatbid \
    && adduser -S -D -H -u 1001 -G eatbid eatbid
COPY --from=build --chown=eatbid:eatbid /app/.venv ./.venv

USER eatbid
ENTRYPOINT ["eatbid"]
