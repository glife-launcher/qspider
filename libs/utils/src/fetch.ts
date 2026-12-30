// gl: upstream retries a failed fetch through https://proxy.qspider.xyz/, which sends the file's address to a third
// party. The launcher serves every file itself, so a failure is just a failure. The name stays: it has callers
// upstream still edits.
export function fetchProxyFallback(url: string): Promise<Response> {
  return fetch(url);
}
