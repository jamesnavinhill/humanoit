// Small LRU cache for provider jobs keyed by their manifest key.
export function createJobCache({limit = 64} = {}) {
  if (!Number.isInteger(limit) || limit < 1) throw new Error('Cache limit must be a positive integer')
  const entries = new Map()
  const hits = {count: 0}
  return {
    get(key) {
      if (!entries.has(key)) return undefined
      const value = entries.get(key)
      entries.delete(key)
      entries.set(key, value)
      hits.count++
      return value
    },
    set(key, value) {
      if (entries.has(key)) entries.delete(key)
      entries.set(key, value)
      while (entries.size > limit) entries.delete(entries.keys().next().value)
      return value
    },
    has(key) { return entries.has(key) },
    invalidate(key) { return entries.delete(key) },
    clear() { entries.clear() },
    get size() { return entries.size },
    get hits() { return hits.count },
  }
}
