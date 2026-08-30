import { type INestApplication } from "@nestjs/common";
import {
	DocumentBuilder,
	type OpenAPIObject,
	SwaggerModule,
} from "@nestjs/swagger";
import { apiReference } from "@scalar/nestjs-api-reference";

/**
 * Builds the OpenAPI document from the app's controller/DTO decorators. Shared
 * by the live Scalar reference (`setupOpenApi`) and the static spec export
 * (`npm run openapi:export`).
 */
export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
	const config = new DocumentBuilder()
		.setTitle("Seat Booking core-api")
		.setDescription(
			"Pessimistic-locking seat-booking API with DB-backed idempotency. Scaling-lab baseline.",
		)
		.setVersion("0.1.0")
		.build();

	return SwaggerModule.createDocument(app, config);
}

/** Mounts the Scalar API reference at `GET /reference`. */
export function setupOpenApi(app: INestApplication): void {
	const document = buildOpenApiDocument(app);

	app.use(
		"/reference",
		apiReference({
			content: document,
			pageTitle: "Seat Booking API Reference",
		}),
	);
}
