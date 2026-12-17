/** Retire uniquement le fond blanc accessible depuis les bords de la photo.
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
