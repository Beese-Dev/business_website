import type { MDXComponents } from "mdx/types";

export function useMDXComponents(components: MDXComponents): MDXComponents {
  return {
    h1: ({ children }) => (
      <h1 className="mt-2 text-4xl font-bold text-brand-dark sm:text-5xl">
        {children}
      </h1>
    ),
    h2: ({ children }) => (
      <h2 className="mt-10 border-t border-border pt-8 text-2xl font-bold text-brand-dark sm:text-3xl">
        {children}
      </h2>
    ),
    p: ({ children }) => (
      <p className="mt-4 text-lg leading-8 text-muted">{children}</p>
    ),
    ul: ({ children }) => (
      <ul className="mt-6 list-disc space-y-3 pl-5 text-lg text-muted">
        {children}
      </ul>
    ),
    li: ({ children }) => <li className="pl-2">{children}</li>,
    ...components,
  };
}