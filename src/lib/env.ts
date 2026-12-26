import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  APP_TIMEZONE: z.string().min(1).default("Asia/Kolkata"),
  SESSION_IDLE_MINUTES: z.coerce.number().int().min(5).max(720).default(30),
  SESSION_MAX_HOURS: z.coerce.number().int().min(1).max(168).default(12),
  SESSION_COOKIE_SECURE: z.enum(["true", "false"]).default("false"),
});

export type AppEnv = z.infer<typeof schema>;

export function getAppTimezone(): string {
  const value = process.env.APP_TIMEZONE?.trim();
  return value || "Asia/Kolkata";
}

export function getEnv(): AppEnv {
  return schema.parse({
    DATABASE_URL: process.env.DATABASE_URL,
    APP_TIMEZONE: process.env.APP_TIMEZONE,
    SESSION_IDLE_MINUTES: process.env.SESSION_IDLE_MINUTES,
    SESSION_MAX_HOURS: process.env.SESSION_MAX_HOURS,
    SESSION_COOKIE_SECURE: process.env.SESSION_COOKIE_SECURE,
  });
}
