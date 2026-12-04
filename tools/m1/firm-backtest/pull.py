"""모듈 책임: 운영 PostgreSQL에서 채점에 쓸 공고·투찰 행을 읽기 전용 세션으로 받아 CSV와 실행 기록을 쓰고, 서버에서 센 줄 수와 대조해 잘림 없이 받았는지 확인한다.

행 정의는 서버 `drizzle-market-round-reader.ts`의 `ownMarketRevisions`·`marketRoundQuery`와 같다(최신 개정본은 관측 번호 순,
예정/기초 0.969~1.031, 투찰률 0~200). 다른 점은 업체 넷의 합집합을 한 번에 받고 업체별 고르기는 `scoring.py`가 한다는 것뿐이다.
kubectl exec 출력은 오류 없이 잘린 적이 있어 받은 줄 수를 같은 질의의 count와 맞춰 보고, 어긋나면 파일을 쓰지 않고 멈춘다.
"""
from __future__ import annotations

import argparse
import base64
import csv
import io
import json
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

from market_pick import load_distribution, load_method
from scoring import shift_month

DEFAULT_OUT = Path("F:/Project/eat-bid/data/mechanism/firm-backtest")

ROWS_SQL = """
with own as (
  select distinct auction_attempt_id from core.bid_submission
   where supplier_party_id = any('{{{parties}}}'::bigint[]) and opened_at >= '{start}' and opened_at < '{stop}'
), latest as (
  select distinct on (r.auction_attempt_id) r.auction_attempt_id, r.auction_revision_id, r.base_amount, r.planned_amount,
         r.floor_rate, r.opened_at
    from core.auction_revision r join own using (auction_attempt_id)
   where r.opened_at >= '{start}' and r.opened_at < '{stop}' and r.planned_amount is not null and r.base_amount > 0
     and r.floor_rate = {floor}
   order by r.auction_attempt_id, r.observation_id desc, r.auction_revision_id desc
)
select l.auction_attempt_id, to_char(l.opened_at at time zone 'Asia/Seoul', 'YYYY-MM') as month,
       round(l.planned_amount / l.base_amount, 8) as planned_ratio, b.supplier_party_id,
       round((b.bid_rate / l.floor_rate) * (l.planned_amount / l.base_amount), 8) as floor_relative, b.supplier_label
  from latest l join core.bid_submission b on b.auction_revision_id = l.auction_revision_id
 where l.planned_amount / l.base_amount between 0.969 and 1.031 and b.bid_rate > 0 and b.bid_rate < 200
"""


def kst_month_start(month: str) -> str:
    return f"{month}-01 00:00+09"


def _kubectl(context: str, args: list[str], stdin: bytes | None = None) -> bytes:
    result = subprocess.run(["kubectl", "--context", context, *args], input=stdin, capture_output=True, check=False)
    if result.returncode != 0:
        raise SystemExit(f"kubectl 실패: {result.stderr.decode('utf-8', 'replace')[-500:]}")
    return result.stdout


def _psql(context: str, namespace: str, sql: str) -> bytes:
    pods = _kubectl(context, ["-n", namespace, "get", "pods", "-o", "name"]).decode().split()
    pod = next((name for name in pods if name.startswith("pod/postgres-")), None)
    if pod is None:
        raise SystemExit("postgres 파드를 찾지 못했다")
    secret = json.loads(_kubectl(context, ["-n", namespace, "get", "secret", "eatbid-database-api", "-o", "json"]))
    url = base64.b64decode(secret["data"]["DATABASE_URL"]).decode()
    # 파드 안에서 붙으므로 서비스 주소 대신 loopback으로 바꾼다. URL은 출력에 남기지 않는다.
    url = re.sub(r"@[^/:@]+(:\d+)?/", "@127.0.0.1:5432/", url)
    command = ["-n", namespace, "exec", "-i", pod, "--", "psql", url, "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1",
               "-c", "SET default_transaction_read_only=on", "-f", "-"]
    return _kubectl(context, command, stdin=sql.encode())


def main(argv: list[str]) -> None:
    parser = argparse.ArgumentParser(description="채점용 공고·투찰 행을 운영 DB에서 읽기 전용으로 받는다")
    parser.add_argument("--parties", required=True, help="업체 supplier_party_id 쉼표 목록")
    parser.add_argument("--from", dest="first", required=True, help="채점 첫 달 YYYY-MM (창만큼 앞부터 받는다)")
    parser.add_argument("--through", required=True, help="채점 마지막 달 YYYY-MM")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--context", default="eatbid-prod")
    parser.add_argument("--namespace", default="eatbid")
    args = parser.parse_args(argv)

    method, distribution = load_method(), load_distribution()
    parties = sorted({int(value) for value in args.parties.split(",")})
    start = kst_month_start(shift_month(args.first, -method.window_months))
    stop = kst_month_start(shift_month(args.through, 1))
    body = " ".join(ROWS_SQL.format(parties=",".join(map(str, parties)), start=start, stop=stop, floor=method.floor_rate).split())

    raw = _psql(args.context, args.namespace, f"set statement_timeout='280s';\n\\copy ({body} order by 1, 4) to stdout with csv header\n")
    rows = list(csv.reader(io.StringIO(raw.decode("utf-8"))))
    header, data = rows[0], rows[1:]
    counted = _psql(args.context, args.namespace,
                    f"set statement_timeout='280s';\nselect count(*), count(distinct auction_attempt_id) from ({body}) t;\n")
    total, attempts = (int(v) for v in counted.decode().strip().splitlines()[-1].split("|"))
    got_attempts = len({row[0] for row in data})
    if (len(data), got_attempts) != (total, attempts):
        raise SystemExit(f"받은 행 {len(data)}·공고 {got_attempts}가 서버 count {total}·{attempts}와 다르다 — 잘렸을 수 있어 쓰지 않는다")

    args.out.mkdir(parents=True, exist_ok=True)
    stem = f"rows-{args.first}-{args.through}"
    with (args.out / f"{stem}.csv").open("w", encoding="utf-8", newline="") as handle:
        csv.writer(handle).writerows([header, *data])
    meta = {"parties": parties, "opened_from": start, "opened_before": stop, "rows": total, "auctions": attempts,
            "method_version": method.version, "distribution_version": distribution.version,
            "pulled_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "context": args.context}
    (args.out / f"{stem}.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{args.out / stem}.csv — 행 {total}, 공고 {attempts} (서버 count와 일치)")


if __name__ == "__main__":
    main(sys.argv[1:])
