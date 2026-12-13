import type { PrismaClient } from "@prisma/client";
import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import { env } from "./env.js";
import { errorHandler, notFoundHandler } from "./errors/error-handler.js";
import { createRequestLogger } from "./middleware/request-logger.js";
import { requireJsonBody } from "./middleware/require-json.js";
import { createTrustedOriginMiddleware } from "./middleware/trusted-origin.js";
import { createArgon2PasswordHasher } from "./modules/auth/argon2-password-hasher.js";
import { createAuthController } from "./modules/auth/auth.controller.js";
import { createAuthenticationMiddleware } from "./modules/auth/auth.middleware.js";
import { createAuthRepository } from "./modules/auth/auth.repository.js";
import { createAuthRouter } from "./modules/auth/auth.routes.js";
import { createAuthService } from "./modules/auth/auth.service.js";
import { createLoginRateLimiter } from "./modules/auth/login-rate-limiter.js";
import {
  getSessionToken,
  shouldUseSecureCookies,
} from "./modules/auth/session-cookie.js";
import { createBookingsController } from "./modules/bookings/bookings.controller.js";
import { createBookingsRepository } from "./modules/bookings/bookings.repository.js";
import { createBookingsRouter } from "./modules/bookings/bookings.routes.js";
import { createBookingsService } from "./modules/bookings/bookings.service.js";
import { createEventsController } from "./modules/events/events.controller.js";
import { createEventsRepository } from "./modules/events/events.repository.js";
import { createEventsRouter } from "./modules/events/events.routes.js";
import { createEventsService } from "./modules/events/events.service.js";
import { createMediaController } from "./modules/media/media.controller.js";
import { createMediaRouter } from "./modules/media/media.routes.js";
import { createMediaService } from "./modules/media/media.service.js";
import { createS3Storage } from "./modules/storage/s3-storage.js";
import type { StorageAdapter } from "./modules/storage/storage.js";
import { prisma } from "./prisma.js";

export interface AppOptions {
  /**
   * Override the process-wide client. Race tests create one app per Prisma
   * client so competing requests cannot share a single connection.
   */
  prisma?: PrismaClient;
  /**
   * Override object storage in tests. Production leaves this unset and builds
   * the configured S3-compatible adapter once for the whole app.
   */
  storage?: StorageAdapter;
}

export function createApp(options: AppOptions = {}): Express {
  const db = options.prisma ?? prisma;
  const storage =
    options.storage ??
    createS3Storage({
      endpoint: env.STORAGE_ENDPOINT,
      region: env.STORAGE_REGION,
      bucket: env.STORAGE_BUCKET,
      accessKeyId: env.STORAGE_ACCESS_KEY_ID,
      secretAccessKey: env.STORAGE_SECRET_ACCESS_KEY,
      forcePathStyle: env.STORAGE_FORCE_PATH_STYLE,
    });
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
  app.use(
    createTrustedOriginMiddleware(
      env.TRUSTED_ORIGINS,
      (request) => getSessionToken(request.headers.cookie) !== undefined,
    ),
  );
  app.use(requireJsonBody);
  app.use(express.json());

  const passwordHasher = createArgon2PasswordHasher(env);
  const authRepository = createAuthRepository(db);
  const authService = createAuthService(authRepository, passwordHasher);
  const authController = createAuthController(authService, {
    secureCookies: shouldUseSecureCookies(env.NODE_ENV),
  });
  const authenticationMiddleware = createAuthenticationMiddleware(authService);
  const eventsRepository = createEventsRepository(db);
  const eventsService = createEventsService(eventsRepository);
  const eventsController = createEventsController(eventsService);
  const bookingsRepository = createBookingsRepository(db);
  const bookingsService = createBookingsService(bookingsRepository);
  const bookingsController = createBookingsController(bookingsService);
  const mediaService = createMediaService(storage, env.STORAGE_PUBLIC_PATH);
  const mediaController = createMediaController(mediaService);
  const loginRateLimiter = createLoginRateLimiter({
    limit: env.LOGIN_RATE_LIMIT_MAX,
    windowMs: env.LOGIN_RATE_LIMIT_WINDOW_MS,
  });

  app.use(
    "/api/auth",
    createAuthRouter(authController, loginRateLimiter, authenticationMiddleware),
  );
  app.use("/api/events", createEventsRouter(eventsController, authenticationMiddleware));
  app.use("/api/bookings", createBookingsRouter(bookingsController, authenticationMiddleware));
  app.use("/api/media", createMediaRouter(mediaController, authenticationMiddleware));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
