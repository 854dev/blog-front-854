// Copied from PH-CMS admin-ui (src/lib/contentBlockAdapter.ts): API block document <-> Tiptap JSON.
import type { ContentBlock, ContentBlockDocument } from "./content-block.schema.ts";

type ApiRichTextDoc = Extract<ContentBlock, { type: "richText" }>["doc"];

export type EditorJsonNode = {
  type: string;
  attrs?: Record<string, unknown>;
  text?: string;
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
  content?: EditorJsonNode[];
};

const apiToEditorNames: Record<string, string> = {
  bullet_list: "bulletList",
  ordered_list: "orderedList",
  list_item: "listItem",
  code_block: "codeBlock",
  hard_break: "hardBreak",
};

const editorToApiNames = Object.fromEntries(
  Object.entries(apiToEditorNames).map(([apiName, editorName]) => [
    editorName,
    apiName,
  ]),
);

const mapMarks = (marks: EditorJsonNode["marks"] = []) =>
  marks.map((mark) => {
    if (mark.type !== "link") return { type: mark.type };
    const href = typeof mark.attrs?.href === "string" ? mark.attrs.href : "";
    const title =
      typeof mark.attrs?.title === "string" ? mark.attrs.title : undefined;
    return { type: "link", attrs: { href, ...(title ? { title } : {}) } };
  });

const apiNodeToEditor = (node: EditorJsonNode): EditorJsonNode => {
  const type = apiToEditorNames[node.type] ?? node.type;
  if (node.type === "blockquote") {
    return {
      type,
      content: [
        { type: "paragraph", content: node.content?.map(apiNodeToEditor) },
      ],
    };
  }

  return {
    type,
    ...(node.type === "heading" ? { attrs: { level: node.attrs?.level } } : {}),
    ...(node.text !== undefined ? { text: node.text } : {}),
    ...(node.marks?.length ? { marks: mapMarks(node.marks) } : {}),
    ...(node.content ? { content: node.content.map(apiNodeToEditor) } : {}),
  };
};

const blockquoteContentToApi = (
  content: EditorJsonNode[] = [],
): EditorJsonNode[] => {
  const inline: EditorJsonNode[] = [];
  content.forEach((child, index) => {
    if (child.type !== "paragraph") {
      throw new Error("Block quotes may only contain paragraphs.");
    }
    if (index > 0) inline.push({ type: "hard_break" });
    inline.push(...(child.content ?? []).map(editorNodeToApi));
  });
  return inline;
};

const editorNodeToApi = (node: EditorJsonNode): EditorJsonNode => {
  const type = editorToApiNames[node.type] ?? node.type;
  if (
    ![
      "doc",
      "paragraph",
      "heading",
      "bullet_list",
      "ordered_list",
      "list_item",
      "blockquote",
      "code_block",
      "text",
      "hard_break",
    ].includes(type)
  ) {
    throw new Error(`Unsupported rich-text node: ${node.type}`);
  }

  if (type === "blockquote") {
    return { type, content: blockquoteContentToApi(node.content) };
  }

  return {
    type,
    ...(type === "heading"
      ? { attrs: { level: Number(node.attrs?.level) } }
      : {}),
    ...(node.text !== undefined ? { text: node.text } : {}),
    ...(node.marks?.length ? { marks: mapMarks(node.marks) } : {}),
    ...(node.content ? { content: node.content.map(editorNodeToApi) } : {}),
  };
};

export const apiRichTextToTiptap = (doc: unknown): EditorJsonNode =>
  apiNodeToEditor(doc as EditorJsonNode);

export const tiptapToApiRichText = (doc: EditorJsonNode): ApiRichTextDoc =>
  editorNodeToApi(doc) as ApiRichTextDoc;

export const collectReferencedMediaUids = (
  document?: ContentBlockDocument | null,
): string[] => {
  if (!document) return [];
  return [
    ...new Set(
      document.blocks.flatMap((block) => {
        if (block.type === "image") return [block.mediaUid];
        if (block.type === "video" && block.source.kind === "media")
          return [block.source.mediaUid];
        return [];
      }),
    ),
  ];
};

// Media is an atomic editor node, but remains a first-class API block on disk.
export const blockDocumentToEditor = (
  document?: ContentBlockDocument,
): EditorJsonNode => ({
  type: "doc",
  content: document?.blocks.flatMap((block): EditorJsonNode[] =>
    block.type === "richText"
      ? (apiRichTextToTiptap(block.doc).content ?? []).map((node) => ({
          ...node,
          attrs: { ...node.attrs, cmsBlockId: block.id },
        }))
      : [{ type: "cmsMedia", attrs: { block } }],
  ) ?? [{ type: "paragraph" }],
});

export const editorToBlockDocument = (
  doc: EditorJsonNode,
): ContentBlockDocument | undefined => {
  if (
    !doc.content?.length ||
    (doc.content.length === 1 &&
      doc.content[0].type === "paragraph" &&
      !doc.content[0].content?.length)
  )
    return undefined;
  const blocks: ContentBlock[] = [];
  const ids = new Set<string>();
  const uniqueId = (candidate?: string) => {
    const id =
      candidate && !ids.has(candidate) ? candidate : crypto.randomUUID();
    ids.add(id);
    return id;
  };
  for (const node of doc.content) {
    if (node.type === "cmsMedia") {
      const block = node.attrs?.block as Exclude<
        ContentBlock,
        { type: "richText" }
      >;
      blocks.push({ ...block, id: uniqueId(block.id) });
      continue;
    }
    const previous = blocks.at(-1);
    const sourceId = node.attrs?.cmsBlockId as string | undefined;
    const converted = editorNodeToApi(node);
    if (previous?.type === "richText") previous.doc.content.push(converted);
    else
      blocks.push({
        id: uniqueId(sourceId),
        type: "richText",
        doc: { type: "doc", content: [converted] },
      });
  }
  return { schemaVersion: 1, blocks };
};
