import { ImpactGraph, ImpactStateKey } from './Entities';
import { ImpactResult, simulateScenario } from './ImpactKernel';

function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function readDay(day: string): Date {
  const date = new Date(day + 'T00:00:00Z');
  if (iso(date) !== day || date.getUTCFullYear() < 1900 || date.getUTCFullYear() > 2200) {
    throw new Error('invalid date');
  }
  return date;
}

function endOfMonth(y: number, m: number): Date {
  return new Date(Date.UTC(y, m + 1, 0));
}

export class LabItem {
  owner: string;
  type: string;
  values: Record<string, string>;
  trash: boolean = false;
  rank: number = 0;

  constructor(owner: string, type: string, values: Record<string, string>) {
    this.owner = owner;
    this.type = type;
    this.values = values;
  }

  archived(today: string): boolean {
    return this.type === 'sim' && this.values['auto'] === '是' && this.values['expires'] < today;
  }

  dates(start: string, end: string): string[] {
    const result: string[] = [];
    if (this.type !== 'sub' || this.trash) return result;
    const first = readDay(this.values['date']);
    readDay(start);
    readDay(end);
    const until = this.values['end'] && this.values['end'] < end ? this.values['end'] : end;
    const months: Record<string, number> = { '每周': 0, '每月': 1, '每季': 3, '每半年': 6, '每年': 12 };
    const step = months[this.values['cycle']];
    if (step === undefined) throw new Error('invalid cycle');
    for (let i = 0; i <= 16000; i++) {
      const y = first.getUTCFullYear();
      const m = first.getUTCMonth() + i * step;
      const day = step === 0 ? new Date(first.getTime() + i * 604800000) :
        new Date(Date.UTC(y, m, Math.min(first.getUTCDate(), endOfMonth(y, m).getUTCDate())));
      const value = iso(day);
      if (value > until) break;
      if (value >= start) result.push(value);
    }
    return result;
  }
}

export function labTotals(items: LabItem[], month: string): Map<string, string> {
  const begin = readDay(month + '-01');
  const end = iso(endOfMonth(begin.getUTCFullYear(), begin.getUTCMonth()));
  const sums = new Map<string, number>();
  for (const row of items) {
    const times = row.dates(month + '-01', end).length;
    if (!times) continue;
    const raw = row.values['amount'];
    if (!/^\d{1,9}(\.\d{1,2})?$/.test(raw)) throw new Error('invalid amount');
    const parts = raw.split('.');
    const cents = Number(parts[0]) * 100 + Number(((parts[1] ?? '') + '00').slice(0, 2));
    const key = row.owner + '/' + row.values['currency'];
    const total = (sums.get(key) ?? 0) + cents * times;
    if (!Number.isSafeInteger(total)) throw new Error('invalid total');
    sums.set(key, total);
  }
  const result = new Map<string, string>();
  sums.forEach((total: number, key: string) => {
    result.set(key, Math.floor(total / 100).toString() + '.' + ('0' + (total % 100).toString()).slice(-2));
  });
  return result;
}

export function labScenarios(graph: ImpactGraph, keys: ImpactStateKey[]): ImpactResult[] {
  const result = [simulateScenario(graph, keys)];
  for (let i = 0; i < keys.length; i++) {
    const left = keys.slice();
    left.splice(i, 1);
    result.push(simulateScenario(graph, left));
  }
  return result;
}
