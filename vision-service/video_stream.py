import os
import threading
import time

import cv2

VIDEO_EXTENSIONS = (".mp4", ".avi", ".mov", ".mkv", ".webm")


class VideoStream:
    """Reads frames on a background thread. Sources can be a webcam index,
    an RTSP/HTTP camera URL, or a video file. Files are played at their own
    frame rate and looped, so a recorded clip behaves like a live camera
    (used by the Docker demo and for evaluation)."""

    def __init__(self, source):
        self.source = int(source) if str(source).isdigit() else source
        self.is_file = isinstance(self.source, str) and self.source.lower().endswith(VIDEO_EXTENSIONS) \
            and os.path.exists(self.source)
        self.lock = threading.Lock()
        self.frame = None
        self.status = False
        self.last_seen = 0.0
        self.stopped = False
        threading.Thread(target=self._update, daemon=True).start()

    def _open(self):
        cap = cv2.VideoCapture(self.source)
        cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
        return cap

    def _update(self):
        cap = self._open()
        fps = cap.get(cv2.CAP_PROP_FPS) if self.is_file else 0
        frame_gap = 1 / fps if fps and fps > 0 else 1 / 25
        while not self.stopped:
            ok, frame = cap.read()
            if not ok:
                if self.is_file:
                    cap.set(cv2.CAP_PROP_POS_FRAMES, 0)  # loop the clip
                    time.sleep(frame_gap)
                    continue
                self.status = False
                cap.release()
                time.sleep(2)
                cap = self._open()
                continue
            if self.is_file:
                time.sleep(frame_gap)
            with self.lock:
                self.frame = frame
                self.status = True
                self.last_seen = time.time()
        cap.release()

    def read(self):
        with self.lock:
            return self.status, (None if self.frame is None else self.frame.copy())

    def stop(self):
        self.stopped = True
