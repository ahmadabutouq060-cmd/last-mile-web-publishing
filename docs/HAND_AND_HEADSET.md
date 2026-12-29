# Camera hand control and VR headset (DENTBRIDGE VR)

Both are optional and run in the browser. Mouse, touch and keyboard always work.

## Camera hand control

- Library: `@mediapipe/tasks-vision`, pinned to 0.10.35. Do not upgrade without checking: the
  1.x releases send usage metrics to Google (see their README privacy notice).
- Model: `public/models/hand_landmarker.task`; source and licence in `public/models/NOTICE.txt`.
- The library, WebAssembly (about 11 MB) and model (about 8 MB) are served by the app and fetched
  only when the camera is started. Camera frames and landmarks are never stored or sent.
- A browser with WebAssembly SIMD and a secure (https) page is needed.
- Guide: https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker?tab=Web

## VR headset

Offered only when the browser reports `immersive-vr` support. Full mouth only: select a tooth, hold
an enlarged inspection copy, exit. Trigger or hand pinch selects and holds; grip also holds.
The mirror, explorer, mirror practice, caries exercise and challenge are not in the headset.

## Still to be checked on real hardware

- Webcam gestures with a real hand: reliability, lighting, left and right hands, pinch limits
  (`src/lib/hand/gestures.ts`), speed on phones and laptops.
- A physical headset, with controllers and with bare hands: comfort, size, distance, frame rate.
- Safari, Firefox, and the camera inside an embedded preview.
