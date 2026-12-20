// Resizes pictures in the browser before upload, so files stay small (free storage is limited).

export function fitWithin(width, height, max) {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

// Crop to a centred square.
export function squareCrop(width, height) {
  const size = Math.min(width, height)
  return { sx: Math.floor((width - size) / 2), sy: Math.floor((height - size) / 2), size }
}

export function extensionForType(type) {
  return { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' }[type] ?? 'jpg'
}

async function draw(file, build) {
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  build(canvas, canvas.getContext('2d'), bitmap)
  bitmap.close?.()
  return canvas
}

function toBlob(canvas, type, quality) {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not process the image'))), type, quality),
  )
}

// Product photo: longest side at most 1280 px.
export async function processProductImage(file) {
  const canvas = await draw(file, (c, ctx, bmp) => {
    const { width, height } = fitWithin(bmp.width, bmp.height, 1280)
    c.width = width
    c.height = height
    ctx.drawImage(bmp, 0, 0, width, height)
  })
  return toBlob(canvas, 'image/webp', 0.82)
}

// Profile picture: 256 x 256 centred square.
export async function processAvatar(file) {
  const canvas = await draw(file, (c, ctx, bmp) => {
    const { sx, sy, size } = squareCrop(bmp.width, bmp.height)
    c.width = 256
    c.height = 256
    ctx.drawImage(bmp, sx, sy, size, size, 0, 0, 256, 256)
  })
  return toBlob(canvas, 'image/webp', 0.85)
}

export const IMAGE_INPUT_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const MAX_ORIGINAL_BYTES = 10 * 1024 * 1024

export function validateImageFile(file) {
  if (!IMAGE_INPUT_TYPES.includes(file.type)) return 'Use a JPEG, PNG or WebP picture'
  if (file.size > MAX_ORIGINAL_BYTES) return 'The picture must be 10 MB or smaller'
  if (file.size === 0) return 'The picture is empty'
  return ''
}
