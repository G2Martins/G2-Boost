import { IconTile } from "@/components/ui/exe-icon";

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
  return (
    <IconTile
      src={URLS.get(ALIAS[id] ?? id) ?? null}
      name={name}
      className={className ?? "size-5"}
    />
  );
}
