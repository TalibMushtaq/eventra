import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import { env } from "./env.js";
import { errorHandler, notFoundHandler } from "./errors/error-handler.js";
import { createRequestLogger } from "./middleware/request-logger.js";
import { requireJsonBody } from "./middleware/require-json.js";
import { createTrustedOriginMiddleware } from "./middleware/trusted-origin.js";
import { createArgon2PasswordHasher } from "./modules/auth/argon2-password-hasher.js";
import { AuthController } from "./modules/auth/auth.controller.js";
import { AuthRepository } from "./modules/auth/auth.repository.js";
import { createAuthRouter } from "./modules/auth/auth.routes.js";
import { AuthService } from "./modules/auth/auth.service.js";
import { BookingsController } from "./modules/bookings/bookings.controller.js";
import { BookingsRepository } from "./modules/bookings/bookings.repository.js";
import { createBookingsRouter } from "./modules/bookings/bookings.routes.js";
import { BookingsService } from "./modules/bookings/bookings.service.js";
import { EventsController } from "./modules/events/events.controller.js";
import { EventsRepository } from "./modules/events/events.repository.js";
import { createEventsRouter } from "./modules/events/events.routes.js";
import { EventsService } from "./modules/events/events.service.js";
import { prisma } from "./prisma.js";

export function createApp(): Express {
  const app = express();

  app.use(createRequestLogger({ enabled: env.NODE_ENV !== "test" }));
  app.use(helmet());
  app.use(
    cors({
      origin: env.TRUSTED_ORIGINS,
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    }),
  );
  app.use(createTrustedOriginMiddleware(env.TRUSTED_ORIGINS));
  app.use(requireJsonBody);
  app.use(express.json());

  const passwordHasher = createArgon2PasswordHasher(env);

  const authRepository = new AuthRepository(prisma);
  const authService = new AuthService(authRepository, passwordHasher);
  const authController = new AuthController(authService);

  const eventsRepository = new EventsRepository(prisma);
  const eventsService = new EventsService(eventsRepository);
  const eventsController = new EventsController(eventsService);

  const bookingsRepository = new BookingsRepository(prisma);
  const bookingsService = new BookingsService(bookingsRepository);
  const bookingsController = new BookingsController(bookingsService);

  app.use("/api/auth", createAuthRouter(authController));
  app.use("/api/events", createEventsRouter(eventsController));
  app.use("/api/bookings", createBookingsRouter(bookingsController));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
