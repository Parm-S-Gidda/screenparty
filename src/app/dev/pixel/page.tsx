import { notFound } from "next/navigation";
import { SpritesShowcase } from "@/components/pixel/showcase/SpritesShowcase";
import { UiShowcase } from "@/components/pixel/showcase/UiShowcase";
import { FxShowcase } from "@/components/pixel/showcase/FxShowcase";
import { BackdropsShowcase } from "@/components/pixel/showcase/BackdropsShowcase";

// Dev-only: every pixel-art asset and system on one page, e.g.
// /dev/pixel?section=sprites|ui|fx|backdrops
export default async function DevPixelPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string }>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const { section } = await searchParams;
  const show = (s: string) => !section || section === s;
  return (
    <main className="pixel min-h-screen space-y-16 p-8">
      {show("sprites") && <SpritesShowcase />}
      {show("ui") && <UiShowcase />}
      {show("fx") && <FxShowcase />}
      {show("backdrops") && <BackdropsShowcase />}
    </main>
  );
}
