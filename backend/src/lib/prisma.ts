import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
    throw new Error("DATABASE_URL não definida.");
}

const connectionTimeoutMillis = Number(process.env.DATABASE_CONNECTION_TIMEOUT_MS ?? 5000);

if (!Number.isSafeInteger(connectionTimeoutMillis) || connectionTimeoutMillis <= 0) {
    throw new Error("DATABASE_CONNECTION_TIMEOUT_MS deve ser um inteiro positivo.");
}

const adapter = new PrismaPg({
    connectionString,
    connectionTimeoutMillis,
});

export const prisma = new PrismaClient({ adapter });
