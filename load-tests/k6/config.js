// Entry points. Each is bundled separately into dist/<path without "src/">.js
// so k6 can run it directly. Add future scenarios here.
export const ENTRY_FILES = [
	"src/scenarios/booking-integrity.ts",
	"src/scenarios/throughput.ts",
];
