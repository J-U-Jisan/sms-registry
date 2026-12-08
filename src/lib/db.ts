import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as typeof globalThis & {
  registryPrisma?: PrismaClient;
};

export function db() {
  // A running dev server can retain a client generated before this model existed.
  if (globalForPrisma.registryPrisma && !globalForPrisma.registryPrisma.paymentRequest) {
    const previous = globalForPrisma.registryPrisma;
    globalForPrisma.registryPrisma = undefined;
    void previous.$disconnect().catch((error) => console.error("Unable to close the previous registry connection:", error));
  }
  if (!globalForPrisma.registryPrisma) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("Set DATABASE_URL before opening the registry. See the project README.");
    }
    const adapter = new PrismaPg({ connectionString, connectionTimeoutMillis: 5_000 });
    globalForPrisma.registryPrisma = new PrismaClient({ adapter });
  }
  return globalForPrisma.registryPrisma;
}
