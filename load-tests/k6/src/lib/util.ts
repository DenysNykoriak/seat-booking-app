/** Parse a k6-style duration ("30s", "2m", "1h") into seconds. */
export function durationToSeconds(d: string): number {
	const m = /^(\d+)(s|m|h)$/.exec(d.trim());
	if (!m) return Number(d) || 0;
	const n = Number(m[1]);
	return m[2] === "h" ? n * 3600 : m[2] === "m" ? n * 60 : n;
}
