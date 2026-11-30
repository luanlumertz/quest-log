import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const { query, disconnect, cleanup, logError } = vi.hoisted(() => ({
    query: vi.fn(),
    disconnect: vi.fn(),
    cleanup: vi.fn(),
    logError: vi.fn(),
}));

vi.mock("../../../src/lib/prisma.js", () => ({
    prisma: { $queryRaw: query, $disconnect: disconnect },
}));
vi.mock("../../../src/services/sandboxCleanup.service.js", () => ({
    cleanupInactiveSandboxUsers: cleanup,
}));
vi.mock("../../../src/lib/logger.js", () => ({ logger: { error: logError } }));

describe("Script de limpeza do sandbox", () => {
    const originalArgv = process.argv;
    const originalExitCode = process.exitCode;

    beforeEach(() => {
        vi.resetModules();
        vi.resetAllMocks();
        vi.stubEnv("APP_ENV", "sandbox");
        vi.stubEnv("NODE_ENV", "production");
        vi.stubEnv("DATABASE_URL", "postgresql://sandbox:fake@localhost/quest_log_sandbox");
        vi.stubEnv("GITHUB_STEP_SUMMARY", undefined);
        vi.spyOn(console, "log").mockImplementation(() => {});
        process.argv = ["node", "cleanupSandbox.js", "--execute"];
        query.mockResolvedValue([{ "?column?": 1 }]);
        disconnect.mockResolvedValue(undefined);
        cleanup.mockResolvedValue({ mode: "execute", candidates: 2, deleted: 2 });
    });

    afterEach(() => {
        process.argv = originalArgv;
        process.exitCode = originalExitCode;
        vi.unstubAllEnvs();
        vi.restoreAllMocks();
    });

    test("deve estabelecer a conexão antes da limpeza e desconectar ao concluir", async () => {
        await import("../../../src/scripts/cleanupSandbox.js");
        await vi.waitFor(() => expect(disconnect).toHaveBeenCalledOnce());

        expect(query).toHaveBeenCalledWith(["SELECT 1"]);
        expect(query.mock.invocationCallOrder[0]).toBeLessThan(
            cleanup.mock.invocationCallOrder[0]!,
        );
        expect(cleanup).toHaveBeenCalledWith({ execute: true });
        expect(console.log).toHaveBeenCalledWith(
            JSON.stringify({ mode: "execute", candidates: 2, deleted: 2 }),
        );
        expect(logError).not.toHaveBeenCalled();
    });

    test("deve identificar falha de conexão sem iniciar a exclusão", async () => {
        query.mockRejectedValue(new Error("Falha ao conectar"));

        await import("../../../src/scripts/cleanupSandbox.js");
        await vi.waitFor(() => expect(logError).toHaveBeenCalledOnce());

        expect(cleanup).not.toHaveBeenCalled();
        expect(disconnect).toHaveBeenCalledOnce();
        expect(logError).toHaveBeenCalledWith(
            expect.objectContaining({ event: "sandbox.cleanup_failed", stage: "connect" }),
            expect.any(String),
        );
        expect(process.exitCode).toBe(1);
    });

    test("deve bloquear outro ambiente antes de tentar conectar", async () => {
        vi.stubEnv("APP_ENV", "production");

        await import("../../../src/scripts/cleanupSandbox.js");
        await vi.waitFor(() => expect(logError).toHaveBeenCalledOnce());

        expect(query).not.toHaveBeenCalled();
        expect(cleanup).not.toHaveBeenCalled();
        expect(logError).toHaveBeenCalledWith(
            expect.objectContaining({ stage: "environment" }),
            expect.any(String),
        );
    });

    test("deve registrar a categoria do P2028 e desconectar após a falha", async () => {
        cleanup.mockRejectedValue(
            Object.assign(new Error("Unable to start a transaction in the given time frame."), {
                code: "P2028",
            }),
        );

        await import("../../../src/scripts/cleanupSandbox.js");
        await vi.waitFor(() => expect(logError).toHaveBeenCalledOnce());

        expect(logError).toHaveBeenCalledWith(
            expect.objectContaining({ stage: "cleanup", reason: "transaction_start_timeout" }),
            expect.any(String),
        );
        expect(disconnect).toHaveBeenCalledOnce();
    });
});
