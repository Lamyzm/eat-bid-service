#!/usr/bin/env bash
# 옛 DB에 리허설 표본을 넣는다. rehearsal 스키마는 운영에 없는 것이며 database 소유자(eatbid)가 만든다.
# - bulk: 4백만 행·약 1GB(색인 포함). import 처리량을 재는 몫이다. 운영 크기 환산은 eatbid-restore(운영 복사본)로 따로 잰다.
# - words: 문자열 정렬 순서. 옛 DB(alpine musl en_US.utf8)와 새 DB(glibc C.UTF-8)의 ORDER BY가 같은지 본다.
# - marker: 특정 시점 복구 시험에서 "그 시각 뒤에 넣은 행이 없다"를 확인하는 표지다.
set -euo pipefail
CTX=${CTX:-k3d-cnpg-rehearsal}
[ "$CTX" != "eatbid-prod" ] || exit 1
kubectl --context "$CTX" -n eatbid exec deploy/postgres -- psql -h 127.0.0.1 -U eatbid -d eatbid -v ON_ERROR_STOP=1 -q -c "
create schema rehearsal;
create table rehearsal.marker(id bigserial primary key, note text not null, at timestamptz not null default now());
create table rehearsal.bulk(id bigint primary key, k text not null, v numeric(14,2) not null, payload text not null);
insert into rehearsal.bulk select g, md5(g::text), (g % 100000)/7.0, repeat(md5((g*7)::text), 4) from generate_series(1, 4000000) g;
create index on rehearsal.bulk(k);
create table rehearsal.words(w text not null);
insert into rehearsal.words values ('가나다'),('가'),('Zebra'),('apple'),('Apple'),('apple pie'),('apple-pie'),('applepie'),('_x'),('ÄÖ'),('é'),('e'),('나 다'),('나다'),('1번'),('10번'),('2번'),('경남 김해시'),('경남김해시'),('a b'),('ab');
insert into rehearsal.marker(note) values ('legacy-seed');
analyze;"
