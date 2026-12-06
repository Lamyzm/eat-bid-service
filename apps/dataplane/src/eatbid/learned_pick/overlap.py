"""모듈 책임: 경쟁 후보 집합 겹침 특징(K2의 짝 특징 다섯)을 연구 `shelf/overlap.py`와 같은 float32 값으로 numpy만 써서 만든다.

대상 공고의 기관·참가제한지역마다 "지난 석 달 그 기관(지역) 공고에 각 업체가 들어온 비율"을 무게로 두고, 업체 기억 공고마다
실제로 들어온 업체 명단이 그 무게를 얼마나 덮는지 잰다. 업체 자신은 두 쪽에서 뺀다. 입찰 시점 정보만 쓴다.

연구는 scipy 희소 행렬로 계산했다. dataplane 이미지에 scipy를 들이지 않으려고 같은 덧셈 순서를 numpy로 옮겼다:
- 무게: `inc[rows].mean(axis=0)`은 float32 `1/n`을 그 공고들 순서로 더한 값이라 업체가 들어온 공고 수 k만으로 정해진다
  (k번째 float32 누적합).
- 무게 합: 압축 행의 0 아닌 값(업체 번호 오름차순)을 `np.add.reduceat`으로 더한다(scipy `_minor_reduce`와 같은 연산).
- 겹침: 희소 곱의 SMMP는 업체 번호 오름차순으로 float32를 하나씩 더한다. 같은 순서의 float32 누적합으로 낸다.
scipy 1.18.1 소스로 확인한 순서이고, 합성 fixture 대조(`tools/learned-pick/fixture.py`)가 비트 단위로 지킨다.
"""

from __future__ import annotations

from collections import defaultdict

import numpy as np
import numpy.typing as npt

N_EXTRA = 5  # ov_org, ov_area, org_known, area_known, log_expected_mass


class OverlapIndex:
    """창(대상 달 앞 석 달) 하한 90% 공고들의 (공고, 업체) 참여와 기관·지역별 공고 목록."""

    def __init__(
        self,
        pair_round: npt.NDArray[np.int64],
        pair_firm: npt.NDArray[np.int64],
        window_rounds: npt.NDArray[np.int64],
        round_org: npt.NDArray[np.int64],
        round_area: npt.NDArray[np.int64],
    ) -> None:
        self.window_rounds = np.asarray(window_rounds, dtype=np.int64)
        self.pos = {r: i for i, r in enumerate(self.window_rounds.tolist())}
        keep = np.isin(pair_round, self.window_rounds)
        pr, pf = pair_round[keep], pair_firm[keep]
        self.firm_ids, fcol = np.unique(pf, return_inverse=True)
        rpos = np.array([self.pos[r] for r in pr.tolist()], dtype=np.int64)
        # 공고 칸 → 들어온 업체 열(오름차순). 같은 (공고, 업체)는 한 번뿐이다.
        order = np.lexsort((fcol, rpos))
        rpos, fcol = rpos[order], fcol[order]
        n_window = len(self.window_rounds)
        counts = np.bincount(rpos, minlength=n_window)
        self._row_ptr = np.r_[0, np.cumsum(counts)]
        self._row_firms = fcol.astype(np.int64)
        self.by_org: dict[int, list[int]] = defaultdict(list)
        self.by_area: dict[int, list[int]] = defaultdict(list)
        for i, (o, a) in enumerate(
            zip(round_org.tolist(), round_area.tolist(), strict=True)
        ):
            self.by_org[o].append(i)
            self.by_area[a].append(i)
        self._weights_cache: dict[tuple[str, int], npt.NDArray[np.float32] | None] = {}

    def _firms_of(self, window_position: int) -> npt.NDArray[np.int64]:
        return self._row_firms[
            self._row_ptr[window_position] : self._row_ptr[window_position + 1]
        ]

    def _weights(self, kind: str, key: int) -> npt.NDArray[np.float32] | None:
        """기관(지역) 공고들에 업체마다 들어온 비율(조밀 float32 벡터). 공고가 없으면 None."""
        cache_key = (kind, key)
        if cache_key not in self._weights_cache:
            rows = (self.by_org if kind == "org" else self.by_area).get(key)
            if not rows:
                self._weights_cache[cache_key] = None
            else:
                k = np.zeros(len(self.firm_ids), dtype=np.int64)
                for row in rows:
                    k[self._firms_of(row)] += 1
                unit = np.float32(1.0 / len(rows))
                running = np.cumsum(
                    np.full(len(rows), unit, dtype=np.float32), dtype=np.float32
                )
                weights = np.zeros(len(self.firm_ids), dtype=np.float32)
                weights[k > 0] = running[k[k > 0] - 1]
                self._weights_cache[cache_key] = weights
        return self._weights_cache[cache_key]

    def features(
        self,
        firm: int,
        tgt_org: npt.NDArray[np.int64],
        tgt_area: npt.NDArray[np.int64],
        mem_rounds: npt.NDArray[np.int64],
    ) -> npt.NDArray[np.float32]:
        """(대상 수, 기억 수, 5) 짝 특징. mem_rounds는 창 안 공고(업체 기억)의 칸 번호다."""
        t, m = len(tgt_org), len(mem_rounds)
        out = np.zeros((t, m, N_EXTRA), dtype=np.float32)
        mpos = [self.pos[r] for r in np.asarray(mem_rounds).tolist()]
        mem_firms = [self._firms_of(p) for p in mpos]
        j = int(np.searchsorted(self.firm_ids, firm))
        fcol = j if (j < len(self.firm_ids) and self.firm_ids[j] == firm) else None
        for slot, (kind, keys) in enumerate((("org", tgt_org), ("area", tgt_area))):
            uniq, inv = np.unique(np.asarray(keys), return_inverse=True)
            ws = [self._weights(kind, key) for key in uniq.tolist()]
            ok = np.array([w is not None for w in ws], dtype=bool)
            if not ok.any():
                continue
            dense = np.stack([w for w in ws if w is not None])
            if fcol is not None:
                wf = dense[:, fcol].copy()
            else:
                wf = np.zeros(dense.shape[0])
            # scipy 압축 행 합: 0 아닌 값만 업체 번호 순으로 reduceat한다.
            nonzero = dense != 0
            lengths = nonzero.sum(axis=1)
            data = dense[nonzero]
            totals = np.zeros(dense.shape[0], dtype=np.float32)
            has_data = lengths > 0
            if has_data.any():
                starts = np.r_[0, np.cumsum(lengths)[:-1]]
                totals[has_data] = np.add.reduceat(data, starts[has_data])
            mass = totals - wf
            ov_raw = np.zeros((dense.shape[0], m), dtype=np.float32)
            for col, firms in enumerate(mem_firms):
                if len(firms):
                    ov_raw[:, col] = np.cumsum(
                        dense[:, firms], axis=1, dtype=np.float32
                    )[:, -1]
            ov = ov_raw - wf[:, None]  # 업체 자신 몫을 뺀다(기억 공고에는 늘 들어 있다)
            good = mass > 1e-9
            vals = np.zeros(ov.shape, dtype=np.float32)
            vals[good] = ov[good] / mass[good, None]
            row_of = np.full(len(uniq), -1)
            row_of[np.flatnonzero(ok)] = np.arange(ok.sum())
            r = row_of[inv]
            has = r >= 0
            has[has] = good[r[has]]
            out[has, :, slot] = vals[r[has]]
            out[has, :, 2 + slot] = 1.0
            if kind == "org":
                out[has, :, 4] = (np.log1p(mass[r[has]]) - 3.0)[:, None]
        return out
