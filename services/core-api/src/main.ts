import "reflect-metadata";
import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { setupOpenApi } from "./openapi/setup-openapi";

async function bootstrap() {
	const app = await NestFactory.create(AppModule);

	app.useGlobalPipes(
		new ValidationPipe({
			whitelist: true,
			transform: true,
		}),
	);

	// Scalar API reference at GET /reference — enabled unless NODE_ENV=production
	if (process.env.NODE_ENV !== "production") {
		setupOpenApi(app);
	}

	const port = Number(process.env.PORT ?? 3000);
	await app.listen(port);
	console.log(`core-api listening on http://localhost:${port}`);
	console.log(`API reference at   http://localhost:${port}/reference`);
}

bootstrap();
