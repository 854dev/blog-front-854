import { blocksToTree, hasBlocks } from '../../lib/blocks';
import { resolveMedia, type Post } from '../../lib/phcms';
import { BlockContent } from './blocks';

/** content_blocks when present, otherwise the plain-text body. */
export async function ArticleBody({ post }: { post: Post }) {
  const blocks = post.detail?.content_blocks;
  if (hasBlocks(blocks)) {
    const tree = blocksToTree(blocks, await resolveMedia(post));
    if (tree.length) return <div className="article-body is-blocks"><BlockContent tree={tree} /></div>;
  }
  return <div className="article-body">{post.detail?.text || '본문이 아직 작성되지 않았습니다.'}</div>;
}
