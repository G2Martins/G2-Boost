import { expect, test } from "bun:test";
import { Glob } from "bun";

/**
 * Two rules of Docs/security/protected-storage.md that one forgotten call breaks for an elevated
 * app: files are written through `registry::write_atomic`/`write_new`, and DLLs load from System32.
 */
test("the Rust code outside tests uses the one writer and System32-only DLL loads", async () => {
  const found: string[] = [];
  for (const dir of ["crates", "src-tauri/src"]) {
    for await (const file of new Glob("**/*.rs").scan(dir)) {
      const text = await Bun.file(`${dir}/${file}`).text();
      const code = text.split(/^#\[cfg\(test\)\]/m)[0] ?? "";
      for (const line of code.split("\n"))
        if (/\bfs::write\(|\bFile::create\(|\bfs::copy\(|\bLoadLibrary[AW]\(/.test(line))
          found.push(`${dir}/${file}: ${line.trim()}`);
    }
  }
  expect(found).toEqual([]);
});
