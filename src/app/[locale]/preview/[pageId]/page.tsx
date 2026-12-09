import type { Metadata } from "next";
import { PageRenderer } from "@/engine/registry/render-page";
import { samplePage } from "@/engine/schema/sample-page";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: samplePage.meta.title,
  };
}

export default async function PreviewPage({
  params,
}: {
  params: Promise<{ locale: string; pageId: string }>;
}) {
  await params;
  return <PageRenderer page={samplePage} breakpoint="desktop" />;
}
