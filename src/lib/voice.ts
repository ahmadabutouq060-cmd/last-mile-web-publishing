import type { Lang } from "./clinical";

export type VoiceState = "idle" | "recording" | "transcribing";

export function voiceRecordingSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== "undefined"
  );
}

/**
 * Starts browser microphone capture and hands a ready-to-transcribe File to onReady.
 * Returns a stop() handle so callers can stop or clean up on unmount.
 */
export async function startBrowserVoiceCapture(handlers: {
  onReady: (file: File) => Promise<void>;
  onTooShort: () => void;
}): Promise<{ stop: () => void }> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  let rec: MediaRecorder;
  try {
    rec = new MediaRecorder(stream);
  } catch (error) {
    stream.getTracks().forEach((track) => track.stop());
    throw error;
  }
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data);
  };
  rec.onstop = async () => {
    stream.getTracks().forEach((t) => t.stop());
    const mime = rec.mimeType || "audio/webm";
    const blob = new Blob(chunks, { type: mime });
    if (blob.size < 1024) {
      handlers.onTooShort();
      return;
    }
    const ext = mime.includes("mp4") ? "mp4" : "webm";
    await handlers.onReady(new File([blob], `question.${ext}`, { type: blob.type }));
  };
  try {
    rec.start();
  } catch (error) {
    stream.getTracks().forEach((track) => track.stop());
    throw error;
  }
  return {
    stop: () => {
      if (rec.state !== "inactive") rec.stop();
    },
  };
}

export function buildSpeechFormData(file: File, lang: Lang): FormData {
  const form = new FormData();
  form.append("file", file);
  form.append("lang", lang);
  return form;
}

export function decodeAudioObjectUrl(base64: string, contentType: string): string {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  return URL.createObjectURL(new Blob([bytes], { type: contentType }));
}
