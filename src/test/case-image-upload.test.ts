import { describe, expect, it, vi } from "vitest";
import { uploadCaseImage } from "@/lib/case-readiness";

describe("private case image uploads", () => {
  it("stores immutable images without requesting a signed link", async () => {
    const upload = vi.fn(async () => ({ error: null }));
    const file = new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], "portrait.png", {
      type: "image/png",
    });
    await uploadCaseImage(upload, "university/image.png", file);
    expect(upload).toHaveBeenCalledExactlyOnceWith("university/image.png", file, {
      contentType: "image/png",
      upsert: false,
    });
  });
  it("rejects invalid files before any upload", async () => {
    const upload = vi.fn();
    for (const file of [
      new File(["<svg/>"], "image.svg", { type: "image/svg+xml" }),
      new File([], "empty.png", { type: "image/png" }),
      new File([new Uint8Array(8 * 1024 * 1024 + 1)], "large.png", { type: "image/png" }),
    ])
      await expect(uploadCaseImage(upload, "university/image.png", file)).rejects.toThrow(
        "under 8 MB",
      );
    expect(upload).not.toHaveBeenCalled();
  });
  it("rejects a disguised image before writing to storage", async () => {
    const upload = vi.fn();
    await expect(
      uploadCaseImage(
        upload,
        "university/image.png",
        new File(["not an image"], "fake.png", { type: "image/png" }),
      ),
    ).rejects.toThrow("does not match");
    expect(upload).not.toHaveBeenCalled();
  });
  it("reports both returned storage errors and rejected upload requests", async () => {
    const file = new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], "portrait.png", {
      type: "image/png",
    });
    await expect(
      uploadCaseImage(async () => ({ error: new Error("denied") }), "university/image.png", file),
    ).rejects.toThrow("could not be uploaded");
    await expect(
      uploadCaseImage(
        async () => {
          throw new Error("offline");
        },
        "university/image.png",
        file,
      ),
    ).rejects.toThrow("offline");
  });
});
