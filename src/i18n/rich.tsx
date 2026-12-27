import { Fragment, type ReactNode } from 'react';

/**
 * Splits a translated string on `{name}` placeholders and drops in React nodes, so
 * markup such as <strong> can sit inside a sentence whose word order varies by language.
 */
export function rich(text: string, nodes: Record<string, ReactNode>): ReactNode {
  return text
    .split(/(\{\w+\})/)
    .map((part, i) => (
      <Fragment key={i}>
        {/^\{\w+\}$/.test(part) ? (nodes[part.slice(1, -1)] ?? part) : part}
      </Fragment>
    ));
}
