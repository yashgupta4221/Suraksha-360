# Sample camera footage

`docker compose up` plays `samples/demo.mp4` on a loop as a fake CCTV camera,
so the CCTV page works without real hardware.

Put any short clip of people walking here and name it `demo.mp4`, for example a
free stock clip from Pexels or Pixabay (search "people walking street CCTV").
Video files are git-ignored so they never bloat the repo.

Several cameras: add more files and list them in `.env.local`:

    CAMERAS=gate=/samples/gate.mp4,corridor=/samples/corridor.mp4
