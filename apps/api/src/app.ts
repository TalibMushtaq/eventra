import express, { type Express } from "express";
import { authRouter } from "./modules/auth/auth.router.js";

export function createApp(): Express {
  const app = express();
  app.use(express.json());
  app.use("/api/auth", authRouter);
  return app;
}
