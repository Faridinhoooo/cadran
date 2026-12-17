/** Retire uniquement le fond blanc accessible depuis les bords de la vignette.
 * Les zones blanches entourées (écran, flash, logos) restent intactes. */
export function clearPhotoEdges({ data, width, height }: Pick<ImageData, "data" | "width" | "height">) {
  const queue = new Uint32Array(width * height);
  let count = 0;
  function visit(pixel: number) {
    const i = pixel * 4;
    if (!data[i+3] || Math.min(data[i], data[i+1], data[i+2]) < 241) return;
    data[i+3] = 0;
    queue[count++] = pixel;
  }
  for (let x = 0; x < width; x++) {
    visit(x);
    visit((height-1)*width+x);
  }
  for (let y = 0; y < height; y++) {
    visit(y*width);
    visit((y+1)*width-1);
  }
  for (let head = 0; head < count; head++) {
    const i = queue[head];
    if (i % width) visit(i-1);
    if (i % width !== width-1) visit(i+1);
    if (i >= width) visit(i-width);
    if (i < width*(height-1)) visit(i+width);
  }
  return count;
}

export function rangeCutout(img: HTMLImageElement) {
  const { naturalWidth: width, naturalHeight: height } = img;
  if (!width || !height || width * height > 480 * 480) return;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.drawImage(img, 0, 0);
  const pixels = ctx.getImageData(0, 0, width, height);
  const removed = clearPhotoEdges(pixels);
  if (!removed || removed >= width*height*.95) return;
  ctx.putImageData(pixels, 0, 0);
  return canvas.toDataURL();
}
