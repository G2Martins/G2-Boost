import { IconTile } from "@/components/ui/exe-icon";
import { cn } from "@/lib/utils";

/** Real logos of the companies and apps the UI refers to (each < 4 KB, inlined by Vite). */
const FILES = import.meta.glob<string>("../../assets/brands/*.svg", {
  eager: true,
  import: "default",
  query: "?url",
});
const URLS = new Map(
  Object.entries(FILES).map(([path, url]) => [path.slice(path.lastIndexOf("/") + 1, -4), url]),
);
/** Ids used elsewhere in the app that share a logo. */
const ALIAS: Record<string, string> = {
  anthropic: "claude",
  desktop: "claude",
  code: "claude",
  claude_desktop: "claude",
  claude_code: "claude",
};

/** One-colour marks whose official colour is black or white: drawn in the text colour of the theme. */
const INK = new Set([
  "cursor",
  "epic",
  "github",
  "lmstudio",
  "nzxt",
  "openai",
  "steam",
  "ubisoft",
  "windsurf",
]);

export const hasBrand = (id: string) => URLS.has(ALIAS[id] ?? id);

/** A company's logo by id; its initial on a tile when we have no logo. Decorative: pair it with the name. */
export function BrandIcon({
  id,
  name,
  className,
}: {
  id: string;
  name: string;
  className?: string;
}) {
  const key = ALIAS[id] ?? id;
  const url = URLS.get(key);
  if (url && INK.has(key))
    return (
      <span
        aria-hidden
        data-brand={key}
        className={cn("inline-block shrink-0 bg-foreground", className ?? "size-5")}
        style={{ mask: `url("${url}") center / contain no-repeat` }}
      />
    );
  return <IconTile src={url ?? null} name={name} className={className ?? "size-5"} />;
}

const MAKERS: [RegExp, string][] = [
  [/nvidia|geforce|quadro/i, "nvidia"],
  [/\bamd\b|authenticamd|radeon|ryzen/i, "amd"],
  [/intel/i, "intel"],
];

/** The chip maker's logo read from a hardware name ("NVIDIA GeForce RTX 3050"); nothing when unknown. */
export function MakerIcon({ text, className }: { text?: string | null; className?: string }) {
  const id = MAKERS.find(([re]) => re.test(text ?? ""))?.[1];
  return id ? <BrandIcon id={id} name={id} className={className} /> : null;
}
