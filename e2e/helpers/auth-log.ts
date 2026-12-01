import { spawnSync } from 'node:child_process'

const AUTH_CONTAINER = 'supabase_auth_tcc'

function readAuthLogs(): string {
  const res = spawnSync('docker', ['logs', AUTH_CONTAINER], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
  if (res.error) throw res.error
  if (res.status !== 0) {
    throw new Error(`docker logs ${AUTH_CONTAINER} falhou (status ${res.status}): ${res.stderr}`)
  }
  return (res.stdout ?? '') + (res.stderr ?? '')
}

export function countGetUserTotal(): number {
  let count = 0
  for (const line of readAuthLogs().split('\n')) {
    if (line.includes('"path":"/user"') && line.includes('"method":"GET"')) count++
  }
  return count
}
