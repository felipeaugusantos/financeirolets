/**
 * Decide quais linhas de um arquivo OFX são novas para a conta.
 *
 * O FITID não serve como identidade: o Bradesco numera as linhas pela posição dentro de cada arquivo
 * (N10112, N10128...), então o mesmo código volta em outro mês com outra movimentação, e a mesma
 * movimentação sai com outro código em outro arquivo. A comparação é pelo conteúdo — data, valor e
 * descrição — contando uma a uma: duas linhas iguais no arquivo precisam de duas iguais já gravadas.
 *
 * NADA aqui grava no banco.
 */

export interface OfxLineContent {
  fitid: string;
  posted_at: string;
  amount: number;
  memo: string | null;
}

const cents = (n: number) => Math.round(Number(n) * 100);
const normMemo = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim().toUpperCase();

/** Identidade de uma linha do extrato: mesma data, mesmo valor e mesma descrição. */
export const contentKey = (l: Pick<OfxLineContent, 'posted_at' | 'amount' | 'memo'>) =>
  `${l.posted_at}|${cents(l.amount)}|${normMemo(l.memo)}`;

export interface OfxImportPlan<L extends OfxLineContent, E extends OfxLineContent> {
  /** Linhas a gravar, já com um FITID que não colide com nenhum da conta. */
  fresh: L[];
  /** Linhas do arquivo que já estão gravadas, com a linha correspondente. */
  matched: { line: L; existing: E }[];
}

/**
 * @param lines linhas do arquivo, na ordem em que aparecem
 * @param existingInRange linhas já gravadas da conta entre a menor e a maior data do arquivo
 * @param takenFitids FITIDs do arquivo já usados na conta em qualquer data (o índice único é conta + FITID)
 */
export function planOfxImport<L extends OfxLineContent, E extends OfxLineContent>(
  lines: L[], existingInRange: E[], takenFitids: Iterable<string> = [],
): OfxImportPlan<L, E> {
  const pool = new Map<string, E[]>();
  for (const e of existingInRange) {
    const k = contentKey(e);
    const list = pool.get(k);
    if (list) list.push(e); else pool.set(k, [e]);
  }
  const used = new Set<string>(takenFitids);
  for (const e of existingInRange) used.add(e.fitid);

  const fresh: L[] = [];
  const matched: { line: L; existing: E }[] = [];
  // O mesmo registro repetido dentro do arquivo (mesmo FITID e mesmo conteúdo) conta uma vez só.
  const seenRecord = new Set<string>();

  for (const line of lines) {
    const k = contentKey(line);
    const record = `${line.fitid}|${k}`;
    if (seenRecord.has(record)) continue;
    seenRecord.add(record);

    const candidates = pool.get(k);
    if (candidates && candidates.length > 0) {
      // Prefere a linha gravada com o mesmo FITID, para a releitura do mesmo arquivo ser estável.
      const i = Math.max(0, candidates.findIndex(c => c.fitid === line.fitid));
      matched.push({ line, existing: candidates.splice(i, 1)[0] });
      continue;
    }

    let fitid = line.fitid;
    if (used.has(fitid)) {
      fitid = `${line.fitid}@${line.posted_at}`;
      for (let n = 2; used.has(fitid); n++) fitid = `${line.fitid}@${line.posted_at}#${n}`;
    }
    used.add(fitid);
    fresh.push(fitid === line.fitid ? line : { ...line, fitid });
  }
  return { fresh, matched };
}
