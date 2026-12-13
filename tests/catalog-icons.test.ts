// Every app of the Instalar tab has a bundled logo (src/assets/apps/<winget id>.webp), or is on the
// short list below of apps with no official raster logo (the reasons live in tools/catalog_icons.py).
import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";

const NO_LOGO = new Set([
  "Anthropic.Claude",
  "Anthropic.ClaudeCode",
  "Apple.iTunes",
  "CodecGuide.K-LiteCodecPack.Standard",
  "Google.AndroidStudio",
  "MSI.MSICenter",
  "Microsoft.Sysinternals.ProcessExplorer",
  "Wagnardsoft.DisplayDriverUninstaller",
  "ElectronicArts.EADesktop",
  "Ubisoft.Connect",
  "Adobe.CreativeCloud",
  "Adobe.Acrobat.Reader.64-bit",
  "Nvidia.GeForceNow",
  "GnuPG.Gpg4win",
  "NZXT.CAM",
  "SteelSeries.GG",
  "CrystalDewWorld.CrystalDiskInfo",
  "CrystalDewWorld.CrystalDiskMark",
  "GitHub.cli",
  "Daum.PotPlayer",
  "Microsoft.VCRedist.2015+.x64",
  "Microsoft.VCRedist.2015+.x86",
  "Microsoft.DirectX",
]);

const rs = readFileSync("crates/core/src/catalog.rs", "utf8");
const ids = [...rs.matchAll(/app\("([^"]+)", "/g)].map((m) => m[1] as string);

test("the catalog is parsed", () => {
  expect(ids.length).toBeGreaterThan(150);
});

test("every catalog app has a logo or is on the allowlist", () => {
  const missing = ids.filter((id) => !NO_LOGO.has(id) && !existsSync(`src/assets/apps/${id}.webp`));
  expect(missing).toEqual([]);
});

test("the allowlist has no stale entries", () => {
  const stale = [...NO_LOGO].filter((id) => !ids.includes(id) || existsSync(`src/assets/apps/${id}.webp`));
  expect(stale).toEqual([]);
});
