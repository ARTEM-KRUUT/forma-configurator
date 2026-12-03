/** Лёгкий реестр функции захвата кадра из активного WebGL Canvas для PDF-альбома. */
let snapshotProvider: (() => string | null) | null = null

export function registerSnapshotProvider(fn: (() => string | null) | null): () => void {
  snapshotProvider = fn
  return () => {
    if (snapshotProvider === fn) snapshotProvider = null
  }
}

export function captureSceneSnapshot(): string | null {
  try {
    return snapshotProvider ? snapshotProvider() : null
  } catch {
    return null
  }
}
