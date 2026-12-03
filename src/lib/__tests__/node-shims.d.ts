declare module 'node:fs' {
  const fs: {
    readFileSync: (path: string) => Uint8Array
  }
  export default fs
}

declare module 'node:path' {
  const path: {
    resolve: (...paths: string[]) => string
  }
  export default path
}

declare const process: {
  cwd: () => string
}
