from alerts import AlertSink


def test_cooldown_suppresses_duplicates_per_camera_and_type():
    sink = AlertSink(supabase_url="", service_key="", cooldown=30, start_thread=False)
    assert sink.publish("cam1", "fall", [1], now=0)
    assert not sink.publish("cam1", "fall", [2], now=10)   # same camera+type within cooldown
    assert sink.publish("cam1", "fight", [1, 2], now=10)   # different type
    assert sink.publish("cam2", "fall", [3], now=10)       # different camera
    assert sink.publish("cam1", "fall", [4], now=31)       # cooldown expired


def test_disabled_without_credentials():
    sink = AlertSink(supabase_url="", service_key="", start_thread=False)
    assert sink.enabled is False


def test_enabled_sink_queues_row():
    sink = AlertSink(supabase_url="https://x.supabase.co/", service_key="k", start_thread=False)
    assert sink.publish("cam1", "fall", [7], now=1_700_000_000)
    row = sink.queue.get_nowait()
    assert row["camera_id"] == "cam1" and row["type"] == "fall" and row["track_ids"] == [7]
    assert row["occurred_at"].startswith("2023-11-14T22:13:20")
    assert sink.url == "https://x.supabase.co"
