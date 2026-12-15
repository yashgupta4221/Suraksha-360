"""Scoring helpers for the CCTV detector evaluation (pure Python, unit-tested)."""

from dataclasses import dataclass


@dataclass
class EventScore:
    tp: int
    fp: int
    fn: int
    latencies: list[float]
    hours: float

    @property
    def precision(self) -> float:
        return self.tp / (self.tp + self.fp) if self.tp + self.fp else 0.0

    @property
    def recall(self) -> float:
        return self.tp / (self.tp + self.fn) if self.tp + self.fn else 0.0

    @property
    def f1(self) -> float:
        p, r = self.precision, self.recall
        return 2 * p * r / (p + r) if p + r else 0.0

    @property
    def false_alarms_per_hour(self) -> float:
        return self.fp / self.hours if self.hours else 0.0

    @property
    def mean_latency(self) -> float | None:
        return sum(self.latencies) / len(self.latencies) if self.latencies else None

    def as_dict(self) -> dict:
        return {
            "true_positives": self.tp, "false_positives": self.fp, "false_negatives": self.fn,
            "precision": round(self.precision, 3), "recall": round(self.recall, 3), "f1": round(self.f1, 3),
            "false_alarms_per_hour": round(self.false_alarms_per_hour, 2),
            "mean_detection_latency_s": None if self.mean_latency is None else round(self.mean_latency, 2),
            "hours_of_video": round(self.hours, 3),
        }


def score_events(videos: list[dict], early_tolerance: float = 1.0, late_tolerance: float = 5.0) -> EventScore:
    """Event-level matching for temporally labelled clips (e.g. falls).

    Each video dict: {"duration": s, "truth": [(start, end), ...], "predicted": [t, ...]}.
    A prediction matches a true event if it lands in [start - early, end + late];
    each true event can be matched at most once. Unmatched predictions are false
    alarms; unmatched true events are misses. Latency = prediction - start.
    """
    tp = fp = fn = 0
    latencies: list[float] = []
    total_seconds = 0.0
    for v in videos:
        total_seconds += v["duration"]
        unmatched = sorted(v["truth"])
        for t in sorted(v["predicted"]):
            hit = next((ev for ev in unmatched if ev[0] - early_tolerance <= t <= ev[1] + late_tolerance), None)
            if hit is None:
                fp += 1
            else:
                tp += 1
                latencies.append(t - hit[0])
                unmatched.remove(hit)
        fn += len(unmatched)
    return EventScore(tp, fp, fn, latencies, total_seconds / 3600)


def score_clips(results: list[tuple[bool, bool]]) -> dict:
    """Clip-level binary scoring for datasets labelled per clip (e.g. RWF-2000
    Fight / NonFight). results: [(truth_is_positive, predicted_positive), ...]."""
    tp = sum(1 for t, p in results if t and p)
    tn = sum(1 for t, p in results if not t and not p)
    fp = sum(1 for t, p in results if not t and p)
    fn = sum(1 for t, p in results if t and not p)
    n = len(results)
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    return {
        "clips": n, "true_positives": tp, "true_negatives": tn, "false_positives": fp, "false_negatives": fn,
        "accuracy": round((tp + tn) / n, 3) if n else 0.0,
        "precision": round(precision, 3), "recall": round(recall, 3),
        "f1": round(2 * precision * recall / (precision + recall), 3) if precision + recall else 0.0,
    }
