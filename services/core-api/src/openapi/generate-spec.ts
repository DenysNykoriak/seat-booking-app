import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../app.module";
import { buildOpenApiDocument } from "./setup-openapi";

/**
 * Boots the Nest app (without listening) purely to read the controller/DTO
 * decorators, then writes the OpenAPI spec to disk.
 *
 * Default output: ./openapi.json. Override: `npm run openapi:export -- <path>`.
 */
async function generateSpec(): Promise<void> {
	const outPath = resolve(process.cwd(), process.argv[2] ?? "openapi.json");

	const app = await NestFactory.create(AppModule, { logger: false });
	const document = buildOpenApiDocument(app);
	writeFileSync(outPath, `${JSON.stringify(document, null, 2)}\n`);

	console.log(`OpenAPI spec written to ${outPath}`);
	await app.close();
	process.exit(0);
}

void generateSpec();
