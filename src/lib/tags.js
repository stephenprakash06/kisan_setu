// "Tomato, Chilli ,tomato" -> ['Tomato', 'Chilli']. At most 30 items of at most 40 characters.
export function parseTags(text, { maxItems = 30, maxLength = 40 } = {}) {
  const seen = new Set()
  const out = []
  for (const raw of String(text ?? '').split(/[,\n]/)) {
    const tag = raw.trim().slice(0, maxLength)
    const key = tag.toLowerCase()
    if (tag && !seen.has(key)) {
      seen.add(key)
      out.push(tag)
    }
  }
  return out.slice(0, maxItems)
}

export const joinTags = (list) => (list ?? []).join(', ')
