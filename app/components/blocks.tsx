import type { ReactNode } from 'react';
import type { RenderNode } from '../../lib/blocks';

// Thin JSX layer over lib/blocks.ts: every value is rendered as text or a checked attribute.
function render(node: RenderNode, key: number): ReactNode {
  switch (node.kind) {
    case 'text': return node.text;
    case 'el': {
      const Tag = node.tag;
      return Tag === 'br' ? <br key={key} /> : <Tag key={key}>{node.children.map(render)}</Tag>;
    }
    case 'link':
      return <a key={key} href={node.href} title={node.title} {...(node.external ? { target: '_blank', rel: 'noopener noreferrer nofollow' } : { rel: 'nofollow' })}>{node.children.map(render)}</a>;
    case 'image':
      return <figure key={key} className="block-figure">
        {/* eslint-disable-next-line @next/next/no-img-element -- CMS media hosts are not configured for next/image */}
        <img src={node.src} alt={node.alt} width={node.width} height={node.height} loading="lazy" decoding="async" />
        {node.caption && <figcaption>{node.caption}</figcaption>}
      </figure>;
    case 'youtube':
      return <figure key={key} className="block-figure block-video">
        <iframe src={`https://www.youtube-nocookie.com/embed/${node.videoId}`} title={node.caption ?? 'YouTube 동영상'} loading="lazy"
          allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
        {node.caption && <figcaption>{node.caption}</figcaption>}
      </figure>;
    case 'video':
      return <figure key={key} className="block-figure">
        <video src={node.src} controls preload="metadata" />
        {node.caption && <figcaption>{node.caption}</figcaption>}
      </figure>;
    case 'linkCard':
      return <a key={key} className="link-card" href={node.href} target="_blank" rel="noopener noreferrer nofollow">
        <span className="link-card-site">{node.siteName ?? node.host}</span>
        <strong>{node.title}</strong>
        {node.description && <span className="link-card-description">{node.description}</span>}
        <span className="link-card-url">{node.href}</span>
      </a>;
  }
}

export function BlockContent({ tree }: { tree: RenderNode[] }) {
  return <>{tree.map(render)}</>;
}
