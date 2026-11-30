import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const { adapterConstructor, clientConstructor } = vi.hoisted(() => ({
    adapterConstructor: vi.fn(function () {}),
    clientConstructor: vi.fn(function () {}),
}));

vi.mock("@prisma/adapter-pg", () => ({ PrismaPg: adapterConstructor }));
vi.mock("../../../src/generated/prisma/client.js", () => ({ PrismaClient: clientConstructor }));

describe("prisma.ts", () => {
    beforeEach(() => {
        vi.resetModules();
        vi.stubEnv("DATABASE_URL", "postgresql://test:fake@localhost/quest_log_test");
        vi.stubEnv("DATABASE_CONNECTION_TIMEOUT_MS", undefined);
    });

    afterEach(() => {
        vi.clearAllMocks();
        vi.unstubAllEnvs();
        vi.resetModules();
    });

    test("deve impedir a conexão quando DATABASE_URL não estiver definida", async () => {
        vi.stubEnv("DATABASE_URL", undefined);
        vi.resetModules();

        await expect(import("../../../src/lib/prisma.js")).rejects.toThrow(
            "DATABASE_URL não definida.",
        );
    });

    test.each([
        [undefined, 5000],
        ["30000", 30000],
    ])("deve configurar a espera de conexão %s com %i ms", async (configured, expected) => {
        vi.stubEnv("DATABASE_CONNECTION_TIMEOUT_MS", configured);

        await import("../../../src/lib/prisma.js");

        expect(adapterConstructor).toHaveBeenCalledWith({
            connectionString: "postgresql://test:fake@localhost/quest_log_test",
            connectionTimeoutMillis: expected,
        });
    });

    test.each(["invalido", "0", "-1", "1.5", "", "Infinity"])(
        "deve rejeitar espera inválida %s antes de criar o cliente",
        async (configured) => {
            vi.stubEnv("DATABASE_CONNECTION_TIMEOUT_MS", configured);

            await expect(import("../../../src/lib/prisma.js")).rejects.toThrow(
                "DATABASE_CONNECTION_TIMEOUT_MS deve ser um inteiro positivo.",
            );
            expect(adapterConstructor).not.toHaveBeenCalled();
            expect(clientConstructor).not.toHaveBeenCalled();
        },
    );
});
