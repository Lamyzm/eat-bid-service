"""모듈 책임: 개찰 달 M 하나의 학습 맞춤 모형(K2)을 연구 동결본 `train_attn.py`와 같은 흐름·같은 인자·같은 씨앗으로 CPU torch에서 배운다.

흐름: (업체, 달 k) 학습 단위(2025-06 ≤ k ≤ M−2)에서 묶음 8개를 무작위로 골라 MSE로 배우고, 300걸음마다 M−1달 모든 단위로
λ 후보 넷의 실제 자리 합을 B0(업체 직전 3개월 평균 곡선의 가장 높은 칸)와 견준다. 가장 좋은 (걸음, λ)의 가중치가 모형이다.
B0를 넘는 걸음이 없으면 처음 가중치와 λ=0이 남고 그 모형의 값은 B0와 같다(ADR 0076 결정 4).

연구 코드와 줄마다 같아야 하는 이유: 씨앗이 같아도 난수를 꺼내는 순서·묶음을 만드는 순서·float32 연산 순서가 하나라도 다르면
다른 모형이 나오고, 그러면 연구가 채점한 방법이 아니다(결정 11). 그래서 고치고 싶은 곳(대상 줄을 정렬하지 않는 것 등)도 그대로 둔다.
이 모듈만 torch를 읽는다 — `learn` 이미지 꼴에서만 불린다.
"""

from __future__ import annotations

import time
from collections.abc import Callable, Mapping
from decimal import Decimal

import numpy as np
import numpy.typing as npt

# torch는 `learn` 의존성 그룹에만 있다. CI 타입체크·기본 이미지는 그 그룹을 받지 않으므로 이 import만 풀이 실패를 허용한다.
import torch  # pyright: ignore[reportMissingImports]
from torch import nn  # pyright: ignore[reportMissingImports]

from eatbid.learned_pick.model import (
    CATEGORICAL_KEYS,
    LAYER_KEYS,
    MEM_KEYS,
    PAIR_FEATURES,
    AttentionWeights,
)
from eatbid.learned_pick.overlap import N_EXTRA, OverlapIndex
from eatbid.learned_pick.train_config import (
    FREEZE_CONFIG,
    Checkpoint,
    TrainedModel,
    TrainingConfig,
    TrainingDataError,
)
from eatbid.learned_pick.train_store import TrainingStore, TrainingUnit


def pair_tensor(
    tgt: Mapping[str, torch.Tensor],
    mem: Mapping[str, torch.Tensor],
    n_mem_real: torch.Tensor,
    extra: torch.Tensor | None,
) -> torch.Tensor:
    """대상 (…, T) × 기억 (…, M) → (…, T, M, 23). 연구 `shelf/attn.py`의 `pair_tensor`와 같은 열·같은 연산이다."""

    def eq(key: str) -> torch.Tensor:
        return (tgt[key].unsqueeze(-1) == mem[key].unsqueeze(-2)).to(torch.float32)

    tl, ml = tgt["logbase"].unsqueeze(-1), mem["logbase"].unsqueeze(-2)
    th, mh = tgt["hour"].unsqueeze(-1), mem["hour"].unsqueeze(-2)
    tld, mld = tgt["lead"].unsqueeze(-1), mem["lead"].unsqueeze(-2)
    known_h = (th >= 0) & (mh >= 0)
    known_l = (tld >= 0) & (mld >= 0)
    te = tgt["log_expn"].unsqueeze(-1)
    shape = torch.broadcast_shapes(tl.shape, ml.shape)
    lognm = torch.log(n_mem_real.to(torch.float32).clamp(min=1)) - 5.0
    while lognm.dim() < len(shape):
        lognm = lognm.unsqueeze(-1)
    cols = [
        eq("org"),
        eq("area"),
        eq("sgg"),
        eq("award"),
        eq("ppm"),
        eq("item"),
        eq("weekday"),
        tl - ml,
        (tl - ml).abs(),
        torch.where(known_h, (th - mh).abs() / 6.0, torch.full_like(th - mh, -1.0)),
        torch.where(
            known_l, (tld - mld).clamp(-10, 10) / 5.0, torch.zeros_like(tld - mld)
        ),
        (tgt["month"].unsqueeze(-1) - mem["month"].unsqueeze(-2)) - 2.0,
        te - mem["log_expn"].unsqueeze(-2),
        mem["log_nbids"].unsqueeze(-2) - te,
        tgt["base_ratio"].unsqueeze(-1) - mem["base_ratio"].unsqueeze(-2),
        te - 3.5,
        tl - 15.0,
        lognm,
    ]
    out = torch.stack([c.expand(shape) for c in cols], dim=-1)
    if extra is not None:
        out = torch.cat([out, extra.to(out.dtype)], dim=-1)
    return out


class AttnKernel(nn.Module):
    """연구 `AttnKernel`이다. 마지막 층을 0으로 시작해 처음 모형은 B0 곡선(균등 무게)과 같다."""

    def __init__(self, n_in: int, hidden: int) -> None:
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(n_in, hidden),
            nn.GELU(),
            nn.Linear(hidden, hidden),
            nn.GELU(),
            nn.Linear(hidden, 1),
        )
        # 층을 만드는 순서가 난수 흐름이므로 마지막 층을 따로 먼저 만들지 않고 만든 뒤 꺼낸다.
        last = self.net[-1]
        assert isinstance(last, nn.Linear)
        nn.init.zeros_(last.weight)
        nn.init.zeros_(last.bias)

    def forward(
        self,
        pairs: torch.Tensor,
        curves: torch.Tensor,
        mem_mask: torch.Tensor | None = None,
    ) -> torch.Tensor:
        logits = self.net(pairs).squeeze(-1)
        if mem_mask is not None:
            logits = logits.masked_fill(~mem_mask.unsqueeze(-2), float("-inf"))
        return torch.softmax(logits, dim=-1) @ curves


class _Tensors:
    """창고 배열을 torch로 감싼다. 곡선은 float16 그대로 두고 쓸 때만 float32로 올린다(연구와 같다)."""

    def __init__(self, store: TrainingStore) -> None:
        self.curves = torch.from_numpy(store.curves)
        self.round = torch.from_numpy(store.round)
        self.month = torch.from_numpy(store.month)
        self.features: dict[str, torch.Tensor] = {}
        for key in MEM_KEYS:
            if key == "month":
                continue
            value = torch.from_numpy(np.ascontiguousarray(store.round_features[key]))
            self.features[key] = (
                value.to(torch.int64)
                if key in CATEGORICAL_KEYS
                else value.to(torch.float32)
            )

    def gather(self, rows: torch.Tensor) -> dict[str, torch.Tensor]:
        r = self.round[rows]
        out = {k: v[r] for k, v in self.features.items()}
        out["month"] = self.month[rows].to(torch.float32)
        return out


class Trainer:
    """개찰 달 M 하나를 배운다. 겹침 색인은 달마다 한 번 만들어 둔다."""

    def __init__(
        self,
        store: TrainingStore,
        *,
        award_month: int,
        first_train_month: int,
        config: TrainingConfig = FREEZE_CONFIG,
        log: Callable[[str], None] | None = None,
    ) -> None:
        self.store = store
        self.config = config
        self.award_month = award_month
        self.validation_month = award_month - 1
        self.log = log or (lambda _message: None)
        self.t = _Tensors(store)
        self.units = {k: store.units(k) for k in range(first_train_month, award_month)}
        self.train_units = [
            (k, unit)
            for k in range(first_train_month, award_month - 1)
            for unit in self.units[k]
        ]
        self._overlap: dict[int, OverlapIndex] = {}
        self.rng = np.random.default_rng(config.numpy_seed)

    def _overlap_index(self, month: int) -> OverlapIndex:
        if month not in self._overlap:
            self._overlap[month] = self.store.overlap_index(month)
        return self._overlap[month]

    def _extra(
        self,
        month: int,
        firm: int,
        memory_rows: npt.NDArray[np.int64],
        target_rows: npt.NDArray[np.int64],
    ) -> npt.NDArray[np.float32]:
        target_round = self.store.round[target_rows]
        features = self.store.round_features
        return self._overlap_index(month).features(
            firm,
            np.asarray(features["org"], dtype=np.int64)[target_round],
            np.asarray(features["area"], dtype=np.int64)[target_round],
            self.store.round[memory_rows],
        )

    def _batch(
        self, picked: list[tuple[int, TrainingUnit]]
    ) -> tuple[
        dict[str, torch.Tensor],
        dict[str, torch.Tensor],
        torch.Tensor,
        torch.Tensor,
        torch.Tensor,
        torch.Tensor,
        torch.Tensor,
        torch.Tensor,
    ]:
        cfg = self.config
        memory_rows: list[npt.NDArray[np.int64]] = []
        target_rows: list[npt.NDArray[np.int64]] = []
        n_real: list[int] = []
        for _month, unit in picked:
            mr = np.arange(unit.memory_start, unit.memory_end)
            if len(mr) > cfg.memory_cap:
                mr = np.sort(self.rng.choice(mr, cfg.memory_cap, replace=False))
            tr = np.arange(unit.target_start, unit.target_end)
            if len(tr) > cfg.target_cap:
                # 연구는 대상 줄을 정렬하지 않았다. 순서가 묶음 안 자리를 정하므로 그대로 둔다.
                tr = self.rng.choice(tr, cfg.target_cap, replace=False)
            memory_rows.append(mr)
            target_rows.append(tr)
            n_real.append(unit.memory_end - unit.memory_start)
        b = len(picked)
        m = max(len(x) for x in memory_rows)
        t = max(len(x) for x in target_rows)
        mr_pad = np.zeros((b, m), dtype=np.int64)
        mmask = np.zeros((b, m), dtype=bool)
        tr_pad = np.zeros((b, t), dtype=np.int64)
        tmask = np.zeros((b, t), dtype=bool)
        for i in range(b):
            mr_pad[i, : len(memory_rows[i])] = memory_rows[i]
            mmask[i, : len(memory_rows[i])] = True
            tr_pad[i, : len(target_rows[i])] = target_rows[i]
            tmask[i, : len(target_rows[i])] = True
        extra = np.zeros((b, t, m, N_EXTRA), dtype=np.float32)
        for i, (month, unit) in enumerate(picked):
            extra[i, : len(target_rows[i]), : len(memory_rows[i])] = self._extra(
                month, unit.firm, memory_rows[i], target_rows[i]
            )
        mr_t = torch.from_numpy(mr_pad)
        tr_t = torch.from_numpy(tr_pad)
        return (
            self.t.gather(mr_t),
            self.t.gather(tr_t),
            self.t.curves[mr_t].float(),
            self.t.curves[tr_t].float(),
            torch.from_numpy(mmask),
            torch.from_numpy(tmask),
            torch.tensor(n_real),
            torch.from_numpy(extra),
        )

    @torch.no_grad()
    def evaluate(self, model: AttnKernel) -> dict[float | str, float]:
        """검증 달 모든 단위·대상의 λ별 실제 자리 합과 B0 합(연구 `evaluate_month`와 같은 float32 누적)."""
        cfg = self.config
        model.eval()
        lams = torch.tensor(cfg.lambdas).view(-1, 1, 1)
        sums = torch.zeros(len(cfg.lambdas) + 1)
        month = self.validation_month
        for unit in self.units[month]:
            lo, hi = unit.memory_start, unit.memory_end
            mr = torch.arange(lo, hi)
            mem = self.t.gather(mr)
            c_mem = self.t.curves[mr].float()
            c = c_mem.mean(0)
            nm = torch.tensor([hi - lo])
            for s0 in range(unit.target_start, unit.target_end, cfg.eval_target_chunk):
                s1 = min(unit.target_end, s0 + cfg.eval_target_chunk)
                tr = torch.arange(s0, s1)
                s = self.t.curves[tr].float()
                extra = torch.from_numpy(
                    self._extra(month, unit.firm, np.arange(lo, hi), np.arange(s0, s1))
                )
                pred = model(
                    pair_tensor(self.t.gather(tr), mem, nm.view(1, 1), extra), c_mem
                )
                g0 = torch.argmax(c).repeat(len(tr))
                g = torch.argmax(c + lams * (pred - c), dim=-1)
                sums[0] += s.gather(1, g0.view(-1, 1)).sum()
                sums[1:] += s.gather(1, g.T).sum(0)
        model.train()
        values = sums.numpy()
        return {"B0": float(values[0])} | {
            lam: float(values[i + 1]) for i, lam in enumerate(cfg.lambdas)
        }

    def train(self) -> TrainedModel:
        cfg = self.config
        started = time.monotonic()
        torch.set_num_threads(cfg.threads)
        # 연구는 프로세스 처음에 씨앗을 한 번 두고 바로 이 달의 모형을 만들었다. 같은 난수 흐름이 되도록 모형을 만들기 직전에 둔다.
        torch.manual_seed(cfg.torch_seed)
        if not self.train_units:
            raise TrainingDataError("학습 단위가 하나도 없다")
        if not self.units[self.validation_month]:
            raise TrainingDataError("검증 달 단위가 하나도 없다")
        n_in = len(PAIR_FEATURES) + N_EXTRA
        model = AttnKernel(n_in=n_in, hidden=cfg.hidden)
        optimizer = torch.optim.AdamW(
            model.parameters(),
            lr=float(cfg.learning_rate),
            weight_decay=cfg.weight_decay,
        )
        best_ratio, best_lam, best_step = 1.0, 0.0, 0
        best_state = {k: v.clone() for k, v in model.state_dict().items()}
        history: list[Checkpoint] = []
        for step in range(1, cfg.steps + 1):
            idx = self.rng.choice(len(self.train_units), cfg.batch, replace=False)
            mem, tgt, curves, actual, mmask, tmask, n_real, extra = self._batch(
                [self.train_units[i] for i in idx]
            )
            pred = model(
                pair_tensor(tgt, mem, n_real.view(-1, 1, 1), extra), curves, mmask
            )
            err = ((pred - actual) ** 2).mean(-1)
            loss = (err * tmask).sum() / tmask.sum()
            if not torch.isfinite(loss):
                raise TrainingDataError(f"{step}걸음 손실이 유한하지 않다")
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
            if step % cfg.eval_every == 0 or step == cfg.steps:
                totals = self.evaluate(model)
                ratios = {lam: totals[lam] / totals["B0"] for lam in cfg.lambdas}
                lam_best = max(cfg.lambdas, key=lambda lam: ratios[lam])
                history.append(
                    Checkpoint(step=step, loss=float(loss.detach()), ratios=ratios)
                )
                self.log(
                    f"step {step} loss {float(loss.detach()):.6f} "
                    + " ".join(f"{lam}:{ratios[lam]:.4f}" for lam in cfg.lambdas)
                    + f" {time.monotonic() - started:.0f}s"
                )
                if ratios[lam_best] > best_ratio:
                    best_ratio, best_lam, best_step = ratios[lam_best], lam_best, step
                    best_state = {k: v.clone() for k, v in model.state_dict().items()}
        layers = {
            key: best_state[key].detach().numpy().astype(np.float32, copy=True)
            for key in LAYER_KEYS
        }
        return TrainedModel(
            weights=AttentionWeights(layers=layers, mix=float(best_lam)),
            validation_ratio=Decimal(repr(best_ratio)),
            chosen_step=best_step or None,
            train_unit_count=len(self.train_units),
            validation_unit_count=len(self.units[self.validation_month]),
            history=tuple(history),
            seconds=time.monotonic() - started,
        )
