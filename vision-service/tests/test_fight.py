from fight import FightDetector


def person(pid, x, wrist):
    """A 200 px tall person at x with both wrists at `wrist` (high confidence)."""
    kps = [[0, 0]] * 17
    conf = [0.0] * 17
    kps = [list(p) for p in kps]
    for i in (9, 10):
        kps[i] = list(wrist)
        conf[i] = 0.9
    return {"id": pid, "box": (x, 100, x + 80, 300), "keypoints": kps, "kp_conf": conf}


def test_close_fast_reaching_pair_triggers_one_event():
    det = FightDetector()
    events = []
    for f in range(30):  # 3 s at 10 fps
        t = f / 10
        swing = 150 if f % 2 else 200          # wrist jumps 50 px each frame -> fast
        a = person(1, 100, (175, swing))       # A's wrist reaches into B's box (x 170-250)
        b = person(2, 170, (200, 200))
        _, new = det.update(t, [a, b])
        events.extend(new)
    assert events == [(1, 2)]


def test_far_apart_people_never_fight():
    det = FightDetector()
    for f in range(30):
        swing = 150 if f % 2 else 200
        a = person(1, 100, (140, swing))
        b = person(2, 900, (940, 200))
        fighting, new = det.update(f / 10, [a, b])
        assert not new and not fighting


def test_close_but_still_people_do_not_fight():
    # Standing together talking: close, hands overlapping, but not moving fast.
    det = FightDetector()
    for f in range(30):
        a = person(1, 100, (175, 200))
        b = person(2, 170, (200, 200))
        fighting, new = det.update(f / 10, [a, b])
        assert not new and not fighting
