import { existsSync } from "node:fs";
import dotenv from "dotenv";
import * as esbuild from "esbuild";
import { ENTRY_FILES } from "./config.js";

const WATCH = process.argv.includes("--watch");
const PROD = process.env.NODE_ENV === "production";

const dotenvVars = dotenv.config({ path: ".env" }).parsed ?? {};

/** @type {esbuild.BuildOptions} */
const baseConfig = {
	bundle: true,
	format: "esm",
	platform: "neutral",
	target: "es2020",
	minify: PROD,
	sourcemap: !PROD,
	// k6 built-ins and remote jslib imports must stay external.
	external: ["k6", "k6/*", "https://*"],
	define: {
		__DOTENV__: JSON.stringify(dotenvVars),
	},
	logLevel: "info",
};

if (ENTRY_FILES.length === 0) {
	console.error("config.js: ENTRY_FILES is empty");
	process.exit(1);
}

function outfileFor(entry) {
	return entry.replace(/^src\//, "dist/").replace(/\.ts$/, ".js");
}

async function buildAll() {
	for (const entry of ENTRY_FILES) {
		if (!existsSync(entry)) {
			console.error(`✗ entry not found: ${entry}`);
			process.exit(1);
		}
		const outfile = outfileFor(entry);
		await esbuild.build({ ...baseConfig, entryPoints: [entry], outfile });
		console.log(`✓ ${entry} -> ${outfile}`);
	}
}

if (WATCH) {
	const contexts = [];
	for (const entry of ENTRY_FILES) {
		const ctx = await esbuild.context({
			...baseConfig,
			entryPoints: [entry],
			outfile: outfileFor(entry),
		});
		contexts.push(ctx);
		await ctx.watch();
	}
	console.log(
		`watching ${ENTRY_FILES.length} entr${ENTRY_FILES.length === 1 ? "y" : "ies"}...`,
	);
} else {
	await buildAll();
}
