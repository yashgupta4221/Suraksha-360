"""Sends fall / fight events to Supabase (public.cctv_alerts).

Runs on a background thread so a slow network never stalls video processing.
A cooldown per (camera, type) stops one long incident from flooding the
control room with duplicates, and failed posts are retried with backoff.
Uses only the standard library, so no extra dependency is needed.
"""

import json
import os
import queue
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone

COOLDOWN_SECONDS = float(os.getenv("ALERT_COOLDOWN_SECONDS", "30"))
MAX_RETRIES = 4


class AlertSink:
    def __init__(self, supabase_url: str | None = None, service_key: str | None = None,
                 cooldown: float = COOLDOWN_SECONDS, start_thread: bool = True):
        self.url = (supabase_url or os.getenv("SUPABASE_URL", "")).rstrip("/")
        self.key = service_key or os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
        self.enabled = bool(self.url and self.key)
        self.cooldown = cooldown
        self.last_sent: dict[tuple[str, str], float] = {}
        self.lock = threading.Lock()
        self.queue: queue.Queue = queue.Queue(maxsize=200)
        if not self.enabled:
            print("[alerts] SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set - alerts stay local only")
        elif start_thread:
            threading.Thread(target=self._loop, daemon=True).start()

    def should_send(self, camera_id: str, kind: str, now: float) -> bool:
        """Cooldown gate, separate from I/O so it can be unit-tested."""
        key = (camera_id, kind)
        with self.lock:
            last = self.last_sent.get(key)
            if last is not None and now - last < self.cooldown:
                return False
            self.last_sent[key] = now
            return True

    def publish(self, camera_id: str, kind: str, track_ids: list[int], now: float | None = None) -> bool:
        now = time.time() if now is None else now
        if not self.should_send(camera_id, kind, now):
            return False
        row = {
            "camera_id": camera_id,
            "type": kind,
            "track_ids": [int(t) for t in track_ids if t is not None],
            "occurred_at": datetime.fromtimestamp(now, tz=timezone.utc).isoformat(),
        }
        if not self.enabled:
            return True
        try:
            self.queue.put_nowait(row)
        except queue.Full:
            print("[alerts] queue full - dropping alert", row)
            return False
        return True

    def _post(self, row: dict) -> None:
        req = urllib.request.Request(
            f"{self.url}/rest/v1/cctv_alerts",
            data=json.dumps(row).encode(),
            method="POST",
            headers={
                "apikey": self.key,
                "Authorization": f"Bearer {self.key}",
                "Content-Type": "application/json",
                "Prefer": "return=minimal",
            },
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            if resp.status >= 300:
                raise urllib.error.HTTPError(req.full_url, resp.status, "bad status", resp.headers, None)

    def _loop(self) -> None:
        while True:
            row = self.queue.get()
            for attempt in range(MAX_RETRIES):
                try:
                    self._post(row)
                    print(f"[alerts] sent {row['type']} on {row['camera_id']}")
                    break
                except Exception as exc:  # network errors, 5xx, etc.
                    wait = 2 ** attempt
                    print(f"[alerts] post failed ({exc}); retrying in {wait}s")
                    time.sleep(wait)
            else:
                print("[alerts] giving up on alert", row)
