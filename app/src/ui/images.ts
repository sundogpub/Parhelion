// Images added to Markdown cells (D030): checked, scaled down if large, and turned into data: URLs.
const EXT: Readonly<Record<string, string>> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/svg+xml': 'svg' };
export const IMAGE_TYPES = Object.keys(EXT);
export const UNSUPPORTED_IMAGE = 'Only PNG, JPEG, GIF and SVG images can be added.';

const readDataUrl = (blob: Blob): Promise<string> => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result as string);
  reader.onerror = () => reject(reader.error ?? new Error('could not read the image'));
  reader.readAsDataURL(blob);
});

const load = (url: string): Promise<HTMLImageElement> => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error('could not read the image'));
  img.src = url;
});

// PNG and JPEG larger than maxSide are redrawn at maxSide in their own format. GIF and SVG are kept
// as they are (scaling would lose animation, or turn a drawing into pixels).
export async function prepareImage(file: File, maxSide: number): Promise<{ name: string; dataUrl: string }> {
  const ext = EXT[file.type];
  if (!ext) throw new Error(UNSUPPORTED_IMAGE);
  const name = file.name || `image.${ext}`;
  const original = await readDataUrl(file);
  if (file.type !== 'image/png' && file.type !== 'image/jpeg') return { name, dataUrl: original };
  const img = await load(original);
  const side = Math.max(img.naturalWidth, img.naturalHeight);
  if (side <= maxSide) return { name, dataUrl: original };
  const scale = maxSide / side;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.naturalWidth * scale);
  canvas.height = Math.round(img.naturalHeight * scale);
  (canvas.getContext('2d') as CanvasRenderingContext2D).drawImage(img, 0, 0, canvas.width, canvas.height);
  return { name, dataUrl: canvas.toDataURL(file.type, 0.9) };
}
