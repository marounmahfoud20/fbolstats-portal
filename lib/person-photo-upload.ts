const maxPhotoBytes = 4 * 1024 * 1024;
const photoTypes = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif", "image/bmp", "image/svg+xml"];

export const photoAccept = photoTypes.join(",");

export function personPhotoError(file: File) {
  if (file.size === 0) return "Choose a photo that is not empty.";
  if (file.size > maxPhotoBytes) return "Choose a photo that is 4 MB or smaller.";
  if (!photoTypes.includes(file.type)) return "Choose a PNG, JPEG, WebP, GIF, AVIF, BMP, or SVG image.";
  return null;
}
