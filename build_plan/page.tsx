import { promises as fs } from "fs";
import path from "path";
import { notFound } from "next/navigation";
import { compileMDX } from "next-mdx-remote/rsc";
import { useMDXComponents } from "@/components/MDXComponents";
import type { Metadata } from "next";

type Props = {
  params: { slug: string };
};

function slugToTitle(slug: string) {
  return slug
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const title = slugToTitle(params.slug);
  return {
    title: `${title} | CCB Tech`,
    description: `Learn more about our ${title} services.`,
  };
}

async function getMdxSource(slug: string) {
  const filePath = path.join(
    process.cwd(),
    "content",
    "services",
    `${slug}.mdx`,
  );
  try {
    const source = await fs.readFile(filePath, "utf8");
    return source;
  } catch (error) {
    return null;
  }
}

export default async function ServicePage({ params }: Props) {
  const source = await getMdxSource(params.slug);
  if (!source) {
    notFound();
  }

  const { content } = await compileMDX({
    source,
    components: useMDXComponents({}),
    options: { parseFrontmatter: false },
  });

  return (
    <div className="bg-brand-light">
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
        <article className="prose lg:prose-xl">{content}</article>
      </div>
    </div>
  );
}