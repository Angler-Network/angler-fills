import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { publishStaged, stagingDir } from "./stage";

let root: string;
let target: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "fills-stage-"));
  target = path.join(root, "fixtures");
});
afterEach(() => rm(root, { recursive: true, force: true }));

async function put(file: string, text: string): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, text);
}

describe("publishStaged", () => {
  it("replaces old recorded files with the staged ones and keeps other files", async () => {
    await put(path.join(target, "coingecko", "old.json"), "old");
    await put(path.join(target, "manifest.json"), "old");
    await put(path.join(target, "README.md"), "keep");
    const staging = stagingDir(target);
    await put(path.join(staging, "coingecko", "new.json"), "new");
    await put(path.join(staging, "solana", "tx.json"), "tx");
    await put(path.join(staging, "manifest.json"), "new");

    await publishStaged(staging, target);

    await expect(readFile(path.join(target, "coingecko", "new.json"), "utf8")).resolves.toBe("new");
    await expect(readFile(path.join(target, "coingecko", "old.json"), "utf8")).rejects.toThrow();
    await expect(readFile(path.join(target, "manifest.json"), "utf8")).resolves.toBe("new");
    await expect(readFile(path.join(target, "README.md"), "utf8")).resolves.toBe("keep");
  });

  it("removes a recorded entry the run did not record", async () => {
    await put(path.join(target, "solana", "old-tx.json"), "old");
    const staging = stagingDir(target);
    await put(path.join(staging, "coingecko", "new.json"), "new");
    await put(path.join(staging, "manifest.json"), "new");

    await publishStaged(staging, target);

    await expect(readFile(path.join(target, "solana", "old-tx.json"), "utf8")).rejects.toThrow();
    await expect(readFile(path.join(target, "coingecko", "new.json"), "utf8")).resolves.toBe("new");
  });
});
