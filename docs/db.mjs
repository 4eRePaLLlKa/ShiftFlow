import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'

const ctl = 'C:/Program Files/PostgreSQL/16/bin/pg_ctl.exe'
function run(action, ...args) {
  const result = spawnSync(ctl, [action, '-D', '.local/data', ...args], {
    stdio: action === 'status' ? 'ignore' : 'inherit', windowsHide: true
  })
  if (result.error) throw result.error
  return result.status
}

if (process.argv[2] === 'start') {
  if (run('status') !== 0)
    process.exitCode = run('start', '-l', resolve('.local/postgres.log'), '-o', '-p 55432 -h 127.0.0.1')
} else if (process.argv[2] === 'stop') {
  process.exitCode = run('stop')
}
