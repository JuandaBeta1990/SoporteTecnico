import rateLimit from "express-rate-limit";

// Skip rate limiting entirely in testing environment to prevent false positives in integration tests
const isTestEnv = process.env.NODE_ENV === "test";

export const globalRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 300, // Limit each IP to 300 requests per windowMs
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: false, // Disable the `X-RateLimit-*` headers
  message: {
    error: "Demasiadas peticiones desde esta dirección IP. Por favor intente más tarde."
  },
  skip: () => isTestEnv
});

export const sensitiveActionRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 30, // Limit each IP to 30 write/sensitive requests per 5 minutes
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "Ha realizado demasiadas acciones en poco tiempo. Por favor espere unos minutos antes de intentar de nuevo."
  },
  skip: () => isTestEnv
});
