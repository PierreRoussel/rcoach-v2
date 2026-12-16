import { describe, expect, it, vi } from "vitest";

import { createSaveOnce } from "./save-once";

describe("createSaveOnce", () => {
  it("réutilise la valeur créée quand la suite échoue puis réussit", async () => {
    const saver = createSaveOnce<string>();
    const create = vi
      .fn()
      .mockResolvedValueOnce("tpl-1")
      .mockResolvedValueOnce("tpl-2");
    const after = vi
      .fn()
      .mockRejectedValueOnce(new Error("réseau"))
      .mockResolvedValueOnce(undefined);

    await expect(saver.run(create, after)).rejects.toThrow("réseau");
    expect(saver.saved()).toBe("tpl-1");
    await expect(saver.run(create, after)).resolves.toBe("tpl-1");

    expect(create).toHaveBeenCalledTimes(1);
    expect(after).toHaveBeenNthCalledWith(2, "tpl-1");
  });

  it("recrée après reset", async () => {
    const saver = createSaveOnce<string>();
    const create = vi
      .fn()
      .mockResolvedValueOnce("a")
      .mockResolvedValueOnce("b");
    await saver.run(create, async () => undefined);
    saver.reset();
    await expect(saver.run(create, async () => undefined)).resolves.toBe("b");
  });

  it("ne mémorise rien si la création échoue", async () => {
    const saver = createSaveOnce<string>();
    await expect(
      saver.run(
        () => Promise.reject(new Error("x")),
        async () => undefined,
      ),
    ).rejects.toThrow("x");
    expect(saver.saved()).toBeNull();
  });
});
