import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "eval"))

from metrics import score_clips, score_events  # noqa: E402


def test_event_matching_counts_hits_misses_and_false_alarms():
    videos = [
        {"duration": 60, "truth": [(10, 12)], "predicted": [13.0]},          # hit, 3 s latency
        {"duration": 60, "truth": [(20, 22)], "predicted": []},              # miss
        {"duration": 60, "truth": [], "predicted": [30.0]},                  # false alarm
        {"duration": 60, "truth": [(5, 6)], "predicted": [6.5, 7.0]},        # one hit + one duplicate (FA)
    ]
    s = score_events(videos)
    assert (s.tp, s.fp, s.fn) == (2, 2, 1)
    assert round(s.precision, 3) == 0.5 and round(s.recall, 3) == 0.667
    assert s.mean_latency == (3.0 + 1.5) / 2
    assert round(s.false_alarms_per_hour, 1) == 30.0   # 2 FAs in 4 minutes


def test_event_tolerance_window():
    v = [{"duration": 10, "truth": [(5, 6)], "predicted": [3.9]}]          # too early
    assert score_events(v).tp == 0
    v = [{"duration": 10, "truth": [(5, 6)], "predicted": [4.1]}]          # inside 1 s early tolerance
    assert score_events(v).tp == 1


def test_clip_scoring():
    r = score_clips([(True, True), (True, False), (False, False), (False, True)])
    assert r["accuracy"] == 0.5 and r["precision"] == 0.5 and r["recall"] == 0.5
