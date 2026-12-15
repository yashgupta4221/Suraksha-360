"""Measure how well the fall and fight detectors work on labelled video.

Runs the same pipeline as the live service (YOLOv8-pose + ByteTrack ->
pose rules -> FallDetector / FightDetector) over every clip, using video
time rather than wall-clock time, and reports precision, recall, F1,
detection latency and false alarms per hour.

FALLS — any dataset with per-clip fall intervals, e.g. Le2i or UR Fall.
  labels CSV columns: video,fall_start,fall_end   (seconds; leave both blank
  for clips with no fall; repeat the row for several falls in one clip)

    python eval/evaluate.py fall --videos eval/data/falls --labels eval/data/falls/labels.csv

FIGHTS — RWF-2000 layout (clip-level labels):
  <dir>/Fight/*.avi  and  <dir>/NonFight/*.avi

    python eval/evaluate.py fight --rwf-dir eval/data/RWF-2000/val

Results are printed and written to eval/results/<task>.json. Datasets are
not committed (see eval/README.md for download links and licences).
"""

import argparse
import csv
import json
import os
import sys
import time
from collections import defaultdict
from pathlib import Path

import cv2

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

from fall import FallDetector  # noqa: E402
from fight import FightDetector  # noqa: E402
from pose import classify_pose  # noqa: E402
from metrics import score_clips, score_events  # noqa: E402

FRAME_WIDTH = int(os.getenv("FRAME_WIDTH", "640"))
VIDEO_EXTS = {".avi", ".mp4", ".mov", ".mkv"}


def run_clip(path: Path, want_fall: bool, want_fight: bool, stride: int = 1):
    """Returns (duration_s, fall_times, fight_times) for one video."""
    from detector import PersonDetector  # imported lazily: needs ultralytics

    detector = PersonDetector()  # fresh tracker state per clip
    fall = FallDetector() if want_fall else None
    fight = FightDetector() if want_fight else None
    cap = cv2.VideoCapture(str(path))
    fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
    frame_no, falls, fights = 0, [], []
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        frame_no += 1
        if frame_no % stride:
            continue
        t = frame_no / fps
        if frame.shape[1] > FRAME_WIDTH:
            h = int(frame.shape[0] * FRAME_WIDTH / frame.shape[1])
            frame = cv2.resize(frame, (FRAME_WIDTH, h))
        dets = detector.detect(frame, track=True)
        if fall:
            for d in dets:
                if d.get("id") is None:
                    continue
                raw_pose = classify_pose(d["box"], d.get("keypoints"), d.get("kp_conf"))
                _, new_fall = fall.update(d["id"], t, d["box"], raw_pose)
                if new_fall:
                    falls.append(t)
        if fight:
            _, new = fight.update(t, dets)
            fights.extend(t for _ in new)
    cap.release()
    return frame_no / fps, falls, fights


def eval_falls(videos_dir: Path, labels_csv: Path, stride: int):
    truth = defaultdict(list)
    with open(labels_csv, newline="") as f:
        for row in csv.DictReader(f):
            truth[row["video"]]  # register clip even if it has no fall
            if row.get("fall_start") and row.get("fall_end"):
                truth[row["video"]].append((float(row["fall_start"]), float(row["fall_end"])))
    videos = []
    for i, (name, events) in enumerate(sorted(truth.items()), 1):
        path = videos_dir / name
        if not path.exists():
            print(f"  ! missing {path}, skipping")
            continue
        duration, falls, _ = run_clip(path, True, False, stride)
        print(f"  [{i}/{len(truth)}] {name}: truth={len(events)} predicted={len(falls)}")
        videos.append({"video": name, "duration": duration, "truth": events, "predicted": falls})
    return {"task": "fall", "clips": len(videos), **score_events(videos).as_dict()}


def eval_fights(rwf_dir: Path, stride: int, limit: int | None):
    results = []
    for label, positive in (("Fight", True), ("NonFight", False)):
        clips = sorted(p for p in (rwf_dir / label).iterdir() if p.suffix.lower() in VIDEO_EXTS)
        clips = clips[:limit] if limit else clips
        for i, path in enumerate(clips, 1):
            _, _, fights = run_clip(path, False, True, stride)
            results.append((positive, bool(fights)))
            print(f"  [{label} {i}/{len(clips)}] {path.name}: predicted={'fight' if fights else 'none'}")
    return {"task": "fight", **score_clips(results)}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="task", required=True)
    f = sub.add_parser("fall")
    f.add_argument("--videos", type=Path, required=True)
    f.add_argument("--labels", type=Path, required=True)
    g = sub.add_parser("fight")
    g.add_argument("--rwf-dir", type=Path, required=True)
    g.add_argument("--limit", type=int, default=None, help="max clips per class (quick runs)")
    for p in (f, g):
        p.add_argument("--stride", type=int, default=1, help="process every Nth frame (faster, less accurate)")
    args = ap.parse_args()

    start = time.time()
    if args.task == "fall":
        result = eval_falls(args.videos, args.labels, args.stride)
    else:
        result = eval_fights(args.rwf_dir, args.stride, args.limit)
    result["thresholds"] = {k: v for k, v in os.environ.items() if k.startswith(("FALL_", "FIGHT_"))}
    result["runtime_s"] = round(time.time() - start, 1)

    out = HERE / "results" / f"{args.task}.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(result, indent=2))
    print(json.dumps(result, indent=2))
    print(f"\nSaved to {out}")


if __name__ == "__main__":
    main()
