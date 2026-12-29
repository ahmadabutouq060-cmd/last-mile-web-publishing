---
name: MediaPipe version and metrics
description: Upgrading @mediapipe/tasks-vision or changing camera hand tracking
---

@mediapipe/tasks-vision is pinned to 0.10.35 on purpose.

**Why:** the 1.x releases send usage metrics to Google and require user consent; the app promises that nothing from the camera feature leaves the device.

**How to apply:** before any upgrade, search the package README and bundle for metrics or logging endpoints, and watch network requests in a browser with the camera on.
