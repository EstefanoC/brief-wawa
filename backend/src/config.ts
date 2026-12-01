// Libraries
import { z } from 'zod';

// Defaults that work with a local MongoDB so the project starts without a .env file.
export const envSchema = z.object({
  PORT: z.coerce.number().int().default(3000),
  // Not z.url(): a replica set URI lists several hosts, which isn't a valid URL.
  MONGODB_URI: z
    .string()
    .regex(
      /^mongodb(\+srv)?:\/\/.+/,
      'Expected a mongodb:// or mongodb+srv:// URI',
    )
    .default('mongodb://localhost:27017/wawa'),
});
