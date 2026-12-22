/** hand an image over: the phone's share sheet (which can save to photos) or a plain download */
export async function saveImage(blob: Blob, name: string) {
  const file = new File([blob], name, { type: "image/png" });
  const touch = matchMedia("(pointer: coarse)").matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "i am (not) a robot" });
      return;
    } catch (e) {
      if ((e as Error).name === "AbortError") return; // closed without saving
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
