# CCTV detector evaluation

Measures the fall and fight detectors on public, labelled datasets so the
project can report real numbers (precision, recall, F1, detection latency,
false alarms per hour) instead of "it works in the demo".

## Datasets (not committed — download yourself and check each licence)

| Task  | Dataset | Labels | Where |
|-------|---------|--------|-------|
| Fall  | **Le2i Fall Detection** (indoor, 130+ clips with fall start/end frames) | per-clip frame ranges → convert to seconds | search "Le2i fall detection dataset" |
| Fall  | **UR Fall Detection** (70 sequences) | fall / ADL per sequence | fenix.ur.edu.pl/~mkepski/ds/uf.html |
| Fight | **RWF-2000** (2,000 real surveillance clips, Fight / NonFight) | per clip | github.com/mchengny/RWF2000-Video-Database-for-Violence-Detection (request form) |

Put them under `vision-service/eval/data/` (git-ignored).

For falls, write `labels.csv` with one row per fall (blank start/end for clips without a fall):

```csv
video,fall_start,fall_end
Coffee_room_01/video (1).avi,4.8,6.2
Coffee_room_01/video (5).avi,,
```

## Run (Docker — no local Python needed)

```bash
docker compose --env-file .env.local build vision
docker run --rm -v "$PWD/vision-service/eval:/app/eval" -e VISION_AUTH_DISABLED=1 \
  suraksha-360-vision python eval/evaluate.py fall \
  --videos eval/data/falls --labels eval/data/falls/labels.csv

docker run --rm -v "$PWD/vision-service/eval:/app/eval" -e VISION_AUTH_DISABLED=1 \
  suraksha-360-vision python eval/evaluate.py fight --rwf-dir eval/data/RWF-2000/val --limit 100
```

Results land in `eval/results/<task>.json`. Thresholds come from the same
environment variables as the live service (`FALL_CONFIRM`, `FIGHT_SPEED`, …),
so you can sweep them, e.g. `-e FIGHT_SPEED=0.6`, and record each run.

## How it's scored

* **Falls (event level):** a predicted fall counts as correct if it lands
  between 1 s before the labelled fall starts and 5 s after it ends; each
  labelled fall can be matched once. Extra predictions are false alarms.
  Latency = prediction time − labelled start.
* **Fights (clip level):** a clip is predicted "fight" if the detector fires
  at least once. Reports accuracy, precision, recall and F1 over Fight vs
  NonFight clips.

The scoring code is in `metrics.py` and unit-tested in `tests/test_eval_metrics.py`.

## Reporting honestly

These datasets are staged or scraped footage, not this deployment's cameras.
Present the numbers as "performance on benchmark X", list the thresholds used,
and treat real-site validation (with consent and signage) as future work.
