// Shared typed config factory loaded by every service's ConfigModule.
// It just reads env vars — a service that doesn't use a given namespace simply ignores it.
export default () => ({
  port: parseInt(process.env.PORT ?? "3000", 10),
  nodeEnv: process.env.NODE_ENV ?? "development",

  database: {
    uri: process.env.MONGODB_URI ?? "mongodb://localhost:27017/ecom",
    options: {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
    },
  },

  // Message broker shared by gateway + all microservices.
  rabbitmq: {
    url: process.env.RABBITMQ_URL ?? "amqp://guest:guest@localhost:5672",
  },

  jwt: {
    secret: process.env.JWT_SECRET ?? "dev-secret-change-in-prod",
    accessExpiry: process.env.JWT_ACCESS_EXPIRY ?? "15m",
    refreshSecret: process.env.JWT_REFRESH_SECRET ?? "dev-refresh-secret",
    refreshExpiry: process.env.JWT_REFRESH_EXPIRY ?? "7d",
  },

  email: {
    host: process.env.SMTP_HOST ?? "smtp.gmail.com",
    port: parseInt(process.env.SMTP_PORT ?? "587", 10),
    user: process.env.SMTP_USER ?? "",
    password: process.env.SMTP_PASSWORD ?? "",
    from: process.env.EMAIL_FROM ?? "noreply@ecom.com",
  },

  stripe: {
    secretKey: process.env.STRIPE_SECRET_KEY ?? "",
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? "",
  },

  redis: {
    host: process.env.REDIS_HOST ?? "localhost",
    port: parseInt(process.env.REDIS_PORT ?? "6379", 10),
  },

  frontend: {
    url: process.env.FRONTEND_URL ?? "http://localhost:4200",
  },
});
