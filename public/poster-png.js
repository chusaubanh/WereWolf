// Receive only finished pixels. No room, archive or Chronicle data crosses this boundary.
self.onmessage = async ({ data: bitmap }) => {
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    canvas.getContext("bitmaprenderer").transferFromImageBitmap(bitmap);
    self.postMessage(await canvas.convertToBlob({ type: "image/png" }));
  } catch {
    self.postMessage(null);
  } finally {
    bitmap.close();
  }
};
