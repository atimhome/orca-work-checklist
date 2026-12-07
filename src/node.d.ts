// 背景程式跑在 Node 裡，這裡只宣告用到的部分，免得為了型別另外裝 Node 的型別套件。
declare module 'node:child_process' {
  export function execFile(
    file: string,
    args: readonly string[],
    options: { encoding: 'utf8'; windowsHide?: boolean; timeout?: number; maxBuffer?: number; env?: Record<string, string | undefined> },
    callback: (error: Error | null, stdout: string, stderr: string) => void,
  ): unknown
}

declare module 'node:fs/promises' {
  export function readFile(path: string, encoding: 'utf8'): Promise<string>
}

declare module 'node:os' {
  export function homedir(): string
}

declare module 'node:path' {
  export function join(...parts: string[]): string
}

declare const process: { env: Record<string, string | undefined>; resourcesPath: string }
