#!/usr/bin/env bash
# 모듈 책임: GitHub-hosted Ubuntu runner에 Ubuntu 공식 apt 저장소가 빠져 있으면 되살려 `playwright install --with-deps`가
# 설치할 글꼴 패키지를 찾게 한다(#529).
#
# 왜 있나: 2026-12 ubuntu-26.04 이미지(20261207 등) 일부 VM은 apt 소스에 packages.microsoft.com만 있고 Ubuntu
# archive(mirror+file:/etc/apt/apt-mirrors.txt)가 없다. 그러면 apt-get update가 Microsoft 저장소만 읽고
# fonts-unifont 등 글꼴 일곱이 "Unable to locate package"로 실패해 브라우저 검증 전체가 죽는다
# (2026-12-09 22:07, 12-10 03:26 실측). 같은 결함이 다른 저장소에서도 12월에 보고됐다. 정상 VM에서는 아무것도
# 바꾸지 않는다.
#
# 우회다. runner 이미지가 고쳐지면(로그에 아래 경고가 몇 주 동안 안 찍히면) 이 파일과 부르는 step을 지운다.
set -euo pipefail

sources=(/etc/apt/sources.list /etc/apt/sources.list.d/*)
if grep -qsE '(archive|security)\.ubuntu\.com|apt-mirrors\.txt' "${sources[@]}"; then
  exit 0
fi

# shellcheck disable=SC1091
codename="$(. /etc/os-release && echo "${VERSION_CODENAME}")"
echo "::warning title=Ubuntu apt 저장소 없음::이 runner(${ImageOS:-?} ${ImageVersion:-?})에 Ubuntu archive 소스가 없어 ${codename} 저장소를 더한다(#529)."
ls -la /etc/apt/sources.list.d/ || true

sudo tee /etc/apt/sources.list.d/eatbid-ubuntu-archive.sources > /dev/null <<EOF
Types: deb
URIs: http://azure.archive.ubuntu.com/ubuntu/
Suites: ${codename} ${codename}-updates ${codename}-backports
Components: main universe restricted multiverse
Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg

Types: deb
URIs: http://security.ubuntu.com/ubuntu/
Suites: ${codename}-security
Components: main universe restricted multiverse
Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg
EOF
