import os
import sys

# Tests run without the YOLO / transformers models: detection is disabled and
# auth uses a fixed test secret. Must be set before app modules are imported.
os.environ.setdefault("DETECT", "0")
os.environ.setdefault("GENDER", "0")
os.environ.setdefault("CAMERAS", "")
os.environ.setdefault("VISION_SHARED_SECRET", "test-secret-" + "x" * 32)
os.environ.pop("SUPABASE_URL", None)
os.environ.pop("SUPABASE_SERVICE_ROLE_KEY", None)

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
