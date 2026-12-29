// Reading big numbers the way people type them.

/** "250k", "1.5m", "250,000", and "+500" or "-200" to change `old`. Null if it is no number. */
export function readAmount(text: string, old = 0, max = 9_999_999_999): number | null {
	const m = /^([+-]?)(\d[\d.,\s]*)([kmb]?)$/i.exec(text.trim());
	if (!m) return text.trim() ? null : 0;
	const [, sign, digits, unit] = m;
	let plain = digits.replace(/\s/g, '');
	// "250,000" and "250.000" are thousands. "1.5m" and "1,5m" are not.
	if (/^\d{1,3}([.,]\d{3})+$/.test(plain) && !unit) plain = plain.replace(/[.,]/g, '');
	else plain = plain.replace(',', '.');
	const n = Math.round(Number(plain) * { '': 1, k: 1e3, m: 1e6, b: 1e9 }[unit.toLowerCase()]!);
	if (!Number.isFinite(n)) return null;
	return Math.min(max, Math.max(0, sign === '+' ? old + n : sign === '-' ? old - n : n));
}
