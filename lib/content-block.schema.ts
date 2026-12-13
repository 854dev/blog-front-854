// Copied from PH-CMS admin-ui (src/lib/content-block.schema.ts) for /admin's block editor and save checks.
// The server (core-service src/core/schemas/content-block.schema.ts) remains the final judge; keep in sync.
import { z } from "zod";

export const CONTENT_BLOCK_SCHEMA_VERSION = 1 as const;
export const MAX_CONTENT_BLOCKS = 100;
export const MAX_CONTENT_BLOCK_DOCUMENT_BYTES = 256 * 1024;
export const MAX_CONTENT_BLOCK_STRING_LENGTH = 8_000;
export const MAX_RICH_TEXT_DEPTH = 20;

const BlockIdSchema = z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/, "Invalid block id");
const ShortTextSchema = z.string().trim().max(2_000);
const UrlSchema = z.string().trim().max(2_048).refine((value) => {
	try {
		const url = new URL(value);
		return url.protocol === "http:" || url.protocol === "https:";
	} catch {
		return false;
	}
}, "URL must use http or https");

const SafeLinkHrefSchema = z.string().trim().max(2_048).refine((value) => {
	try {
		const url = new URL(value);
		return url.protocol === "http:" || url.protocol === "https:" || url.protocol === "mailto:";
	} catch {
		return false;
	}
}, "Unsafe link URL");

const TextMarkSchema = z.discriminatedUnion("type", [
	z.object({ type: z.literal("bold") }).strict(),
	z.object({ type: z.literal("italic") }).strict(),
	z.object({ type: z.literal("strike") }).strict(),
	z.object({ type: z.literal("code") }).strict(),
	z.object({ type: z.literal("link"), attrs: z.object({ href: SafeLinkHrefSchema, title: z.string().max(512).nullable().optional() }).strict() }).strict(),
]);

export const ProseMirrorSubsetNodeSchema: z.ZodType<any> = z.lazy(() => z.object({
	type: z.enum([
		"doc", "paragraph", "heading", "bullet_list", "ordered_list", "list_item", "blockquote", "code_block", "text", "hard_break",
	]),
	attrs: z.object({ level: z.number().int().min(1).max(6) }).strict().optional(),
	text: z.string().max(MAX_CONTENT_BLOCK_STRING_LENGTH).optional(),
	marks: z.array(TextMarkSchema).max(16).optional(),
	content: z.array(ProseMirrorSubsetNodeSchema).max(1_000).optional(),
}).strict().superRefine((node, ctx) => {
	const childTypes = (node.content ?? []).map((child: { type: string }) => child.type);
	if (node.type === "doc" && (!node.content?.length || childTypes.some((type: string) => !["paragraph", "heading", "bullet_list", "ordered_list", "blockquote", "code_block"].includes(type)))) {
		ctx.addIssue({ code: z.ZodIssueCode.custom, message: "doc must contain block nodes" });
	}
	if (["paragraph", "heading", "blockquote"].includes(node.type) && childTypes.some((type: string) => !["text", "hard_break"].includes(type))) {
		ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${node.type} may contain only inline nodes` });
	}
	if (["bullet_list", "ordered_list"].includes(node.type) && (!node.content?.length || childTypes.some((type: string) => type !== "list_item"))) {
		ctx.addIssue({ code: z.ZodIssueCode.custom, message: "list must contain list_item nodes" });
	}
	if (node.type === "list_item" && (!node.content?.length || childTypes.some((type: string) => !["paragraph", "bullet_list", "ordered_list"].includes(type)))) {
		ctx.addIssue({ code: z.ZodIssueCode.custom, message: "list_item has invalid children" });
	}
	if (node.type === "code_block" && childTypes.some((type: string) => type !== "text")) {
		ctx.addIssue({ code: z.ZodIssueCode.custom, message: "code_block may contain only text" });
	}
	if (node.type === "text" && typeof node.text !== "string") ctx.addIssue({ code: z.ZodIssueCode.custom, message: "text node requires text" });
	if (node.type !== "text" && node.marks?.length) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "marks are allowed only on text nodes" });
	if (node.type === "heading" && !node.attrs?.level) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "heading requires attrs.level" });
	if (node.type !== "heading" && node.attrs) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "attrs are allowed only on heading" });
	if (["text", "hard_break"].includes(node.type) && node.content) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "inline node cannot have content" });
}));

export const ProseMirrorSubsetDocumentSchema = z.object({
	type: z.literal("doc"),
	content: z.array(ProseMirrorSubsetNodeSchema).min(1).max(1_000),
}).strict().superRefine((document, ctx) => {
	const visit = (node: any, depth: number) => {
		if (depth > MAX_RICH_TEXT_DEPTH) {
			ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Rich text nesting may not exceed ${MAX_RICH_TEXT_DEPTH}` });
			return;
		}
		for (const child of node.content ?? []) visit(child, depth + 1);
	};
	visit(document, 0);
});

const RichTextBlockSchema = z.object({ id: BlockIdSchema, type: z.literal("richText"), doc: ProseMirrorSubsetDocumentSchema }).strict();
const ImageBlockSchema = z.object({ id: BlockIdSchema, type: z.literal("image"), mediaUid: z.string().trim().min(1).max(128), alt: ShortTextSchema.optional(), caption: ShortTextSchema.optional() }).strict();
const VideoBlockSchema = z.object({
	id: BlockIdSchema,
	type: z.literal("video"),
	source: z.discriminatedUnion("kind", [
		z.object({ kind: z.literal("media"), mediaUid: z.string().trim().min(1).max(128) }).strict(),
		z.object({ kind: z.literal("youtube"), url: UrlSchema, videoId: z.string().regex(/^[A-Za-z0-9_-]{11}$/, "Invalid YouTube video ID") }).strict(),
	]),
	caption: ShortTextSchema.optional(),
}).strict();
const LinkPreviewBlockSchema = z.object({
	id: BlockIdSchema,
	type: z.literal("linkPreview"),
	url: UrlSchema,
	preview: z.object({
		title: ShortTextSchema.optional(),
		description: z.string().trim().max(MAX_CONTENT_BLOCK_STRING_LENGTH).optional(),
		imageUrl: UrlSchema.optional(),
		siteName: ShortTextSchema.optional(),
		canonicalUrl: UrlSchema.optional(),
	}).strict().optional(),
	fetchedAt: z.string().datetime({ offset: true }).optional(),
}).strict();

export const ContentBlockSchema = z.discriminatedUnion("type", [RichTextBlockSchema, ImageBlockSchema, VideoBlockSchema, LinkPreviewBlockSchema]);
export type ContentBlock = z.infer<typeof ContentBlockSchema>;

export const ContentBlockDocumentSchema = z.object({
	schemaVersion: z.literal(CONTENT_BLOCK_SCHEMA_VERSION),
	blocks: z.array(ContentBlockSchema).min(1).max(MAX_CONTENT_BLOCKS),
}).strict().superRefine((document, ctx) => {
	const ids = new Set<string>();
	for (const block of document.blocks) {
		if (ids.has(block.id)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Block ids must be unique", path: ["blocks"] });
		ids.add(block.id);
	}
	const bytes = new TextEncoder().encode(JSON.stringify(document)).byteLength;
	if (bytes > MAX_CONTENT_BLOCK_DOCUMENT_BYTES) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Block document exceeds ${MAX_CONTENT_BLOCK_DOCUMENT_BYTES} bytes` });
});

export type ContentBlockDocument = z.infer<typeof ContentBlockDocumentSchema>;
