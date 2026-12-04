// `npm run dev`: API (8787) e web (5173) juntas. Ctrl+C encerra as duas.
import { spawn } from 'node:child_process'

const filhos = ['apps/api', 'apps/web'].map((ws) =>
  spawn('npm', ['run', 'dev', '-w', ws], { stdio: 'inherit', shell: true }),
)
const encerrar = (codigo) => {
  for (const f of filhos) f.kill()
  process.exit(codigo ?? 0)
}
for (const f of filhos) f.on('exit', (codigo) => encerrar(codigo))
process.on('SIGINT', () => encerrar(0))
process.on('SIGTERM', () => encerrar(0))
