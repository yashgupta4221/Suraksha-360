from fall import FallDetector

H = 200  # person box height in px


def upright(x=100, top=100):
    return (x, top, x + 80, top + H)


def lying(x=60, top=260):
    return (x, top, x + 220, top + 70)  # wider than tall


def run(det, frames):
    """frames: list of (t, box, pose). Returns the list of (t, status, new_fall)."""
    return [(t, *det.update(1, t, box, pose)) for t, box, pose in frames]


def test_sudden_fall_is_confirmed_after_hold_time():
    det = FallDetector()
    frames = [(t / 10, upright(), "Standing") for t in range(10)]          # 1 s upright
    frames += [(1.0 + t / 10, lying(), "Lying") for t in range(0, 30)]      # 3 s down
    out = run(det, frames)
    falls = [t for t, status, new in out if new]
    assert len(falls) == 1, "exactly one fall event"
    assert 2.9 <= falls[0] <= 3.2, "confirmed ~FALL_CONFIRM (2 s) after going down"
    assert out[-1][1] == "fallen"


def test_brief_drop_then_standing_is_not_a_fall():
    det = FallDetector()
    frames = [(t / 10, upright(), "Standing") for t in range(10)]
    frames += [(1.0 + t / 10, lying(), "Lying") for t in range(5)]          # 0.5 s, e.g. bending
    frames += [(1.5 + t / 10, upright(), "Standing") for t in range(20)]
    assert not any(new for _, _, new in run(det, frames))


def test_lying_from_the_start_is_not_a_fall():
    # Someone already lying down (e.g. on a bench) with no upright history.
    det = FallDetector()
    frames = [(t / 10, lying(), "Lying") for t in range(50)]
    assert not any(new for _, _, new in run(det, frames))


def test_recovers_to_normal_after_standing_up():
    det = FallDetector()
    frames = [(t / 10, upright(), "Standing") for t in range(10)]
    frames += [(1.0 + t / 10, lying(), "Lying") for t in range(30)]
    frames += [(4.0 + t / 10, upright(), "Standing") for t in range(35)]    # > FALL_RECOVER
    assert run(det, frames)[-1][1] == "normal"


def test_forget_clears_state():
    det = FallDetector()
    det.update(1, 0.0, upright(), "Standing")
    det.forget(1)
    assert 1 not in det.state
