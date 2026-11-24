// Parse decimal text directly into integer paise.
export function toPaise(text: string): number | null {
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ''] = text.split('.');
  const value = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return value > 0 && value <= 999999999999 ? value : null;
}
export function decimal(paise: number): string { return Math.floor(paise / 100) + '.' + String(paise % 100).padStart(2, '0'); }
export function equalShares(total: string, ids: number[]): { userId: number; amount: string }[] {
  const paise = toPaise(total);
  if (paise === null || !ids.length || new Set(ids).size !== ids.length) return [];
  return [...ids].sort((a, b) => a - b).map((userId, i) => ({ userId,
    amount: decimal(Math.floor(paise / ids.length) + (i < paise % ids.length ? 1 : 0)) }));
}

// BigInt rational arithmetic keeps weighted/percentage previews exact at the money limit.
export function splitShares(total: string, ids: number[], method: string, values: Record<number, string>): { userId: number; amount: string }[] {
  if (method === 'EQUAL') return equalShares(total, ids);
  const paise = toPaise(total); if (paise === null || !ids.length || new Set(ids).size !== ids.length) return [];
  const sorted = [...ids].sort((a,b) => a-b);
  const units = sorted.map(id => {
    const text = values[id] ?? ''; if (!/^\d{1,10}(\.\d{1,6})?$/.test(text)) return null;
    const [whole, fraction = ''] = text.split('.'); const value = BigInt(whole) * 1000000n + BigInt(fraction.padEnd(6,'0'));
    return value <= 9999999999990000n ? value : null;
  });
  if (units.some(v => v === null)) return [];
  const weights = units as bigint[]; const sum = weights.reduce((a,b) => a+b, 0n);
  if (method === 'EXACT') {
    if (weights.some(v => v % 10000n !== 0n) || sum !== BigInt(paise) * 10000n) return [];
    return sorted.map((userId,i) => ({ userId, amount: decimal(Number(weights[i]/10000n)) }));
  }
  if (method === 'PERCENTAGE' && sum !== 100000000n || method === 'WEIGHTED' && weights.some(v => v <= 0n) || sum <= 0n) return [];
  const parts = sorted.map((userId,i) => ({ userId, paise: BigInt(paise)*weights[i]/sum, remainder: BigInt(paise)*weights[i]%sum }));
  const left = Number(BigInt(paise) - parts.reduce((a,b) => a+b.paise,0n));
  const order = [...parts].sort((a,b) => a.remainder === b.remainder ? a.userId-b.userId : a.remainder > b.remainder ? -1 : 1);
  for (let i=0;i<left;i++) order[i].paise++;
  return parts.map(p => ({ userId:p.userId, amount:decimal(Number(p.paise)) }));
}
