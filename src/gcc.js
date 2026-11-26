/** Integração com o gcc (somente Node.js). O caminho pode ser definido em PARACELSO_GCC. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const comandoGcc = () => process.env.PARACELSO_GCC || 'gcc';
export const extensaoExecutavel = process.platform === 'win32' ? '.exe' : '';

/** Retorna a primeira linha de `gcc --version` ou null se o gcc não estiver disponível. */
export function versaoGcc() {
  const r = spawnSync(comandoGcc(), ['--version'], { encoding: 'utf8', timeout: 10000, windowsHide: true });
  return r.status === 0 ? r.stdout.split(/\r?\n/)[0] : null;
}

export const AJUDA_GCC = 'gcc não encontrado. Instale o MinGW-w64 (por exemplo, "winget install BrechtSanders.WinLibs.POSIX.UCRT") ' +
  'e reabra o terminal, ou informe o caminho do gcc na variável de ambiente PARACELSO_GCC.';

/** Compila um arquivo C em executável. Retorna { ok, mensagens }. */
export function compilarArquivoC(fonteC, executavel) {
  const r = spawnSync(comandoGcc(), ['-std=c99', '-O2', '-o', executavel, fonteC, '-lm'],
    { encoding: 'utf8', timeout: 60000, windowsHide: true });
  if (r.error) return { ok: false, mensagens: r.error.code === 'ENOENT' ? AJUDA_GCC : r.error.message };
  return { ok: r.status === 0, mensagens: (r.stdout + r.stderr).trim() };
}

/** Compila o código C em uma pasta temporária, executa e devolve as saídas. */
export function compilarEExecutar(codigoC, tempoLimite = 5000) {
  const pasta = mkdtempSync(join(tmpdir(), 'paracelso-'));
  try {
    const fonte = join(pasta, 'programa.c'), exe = join(pasta, `programa${extensaoExecutavel}`);
    writeFileSync(fonte, codigoC, 'utf8');
    const compilacao = compilarArquivoC(fonte, exe);
    if (!compilacao.ok) return { compilacao };
    const r = spawnSync(exe, [], { encoding: 'utf8', timeout: tempoLimite, windowsHide: true });
    return {
      compilacao,
      execucao: {
        codigo: r.status, saida: r.stdout ?? '', erros: r.stderr ?? '',
        tempoEsgotado: r.error?.code === 'ETIMEDOUT',
      },
    };
  } finally {
    try { rmSync(pasta, { recursive: true, force: true, maxRetries: 3 }); } catch { /* pasta temporária */ }
  }
}
