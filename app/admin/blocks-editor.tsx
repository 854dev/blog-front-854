'use client';

// Uses the same PH-CMS block model; image bytes are validated and uploaded by our server.
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { EditorContent, Extension, Node, type Editor, NodeViewWrapper, ReactNodeViewRenderer, useEditor, useEditorState, type NodeViewProps } from '@tiptap/react';
import { NodeSelection, Plugin } from '@tiptap/pm/state';
import { closeHistory } from '@tiptap/pm/history';
import StarterKit from '@tiptap/starter-kit';
import { ContentBlockDocumentSchema, type ContentBlock, type ContentBlockDocument } from '../../lib/content-block.schema';
import { blockDocumentToEditor, editorToBlockDocument } from '../../lib/content-block-adapter';
import type { MediaMap } from '../../lib/blocks';
import { IMAGE_TYPES, imageInputError } from '../../lib/admin-upload';

type MediaBlock = Exclude<ContentBlock, { type: 'richText' }>;
const MediaContext = createContext<MediaMap>({});
const newId = () => crypto.randomUUID();

function MediaView({ node, selected, updateAttributes }: NodeViewProps) {
  const block = node.attrs.block as MediaBlock;
  const media = useContext(MediaContext);
  const uid = block.type === 'image' ? block.mediaUid : block.type === 'video' && block.source.kind === 'media' ? block.source.mediaUid : '';
  const file = uid ? media[uid] : undefined;
  return <NodeViewWrapper className={`body-media${selected ? ' is-selected' : ''}`} contentEditable={false}>
    {block.type === 'image' && (file
      // eslint-disable-next-line @next/next/no-img-element
      ? <img src={file.url} alt={block.alt ?? ''} />
      : <p className="body-media-missing">이미지를 불러올 수 없습니다(블록은 그대로 저장됩니다).</p>)}
    {block.type === 'video' && (block.source.kind === 'youtube'
      ? <iframe title="YouTube 동영상" src={`https://www.youtube-nocookie.com/embed/${block.source.videoId}`} allowFullScreen />
      : file ? <video src={file.url} controls /> : <p className="body-media-missing">동영상을 불러올 수 없습니다(블록은 그대로 저장됩니다).</p>)}
    {block.type === 'linkPreview' && <div className="body-link-card">
      <strong>{block.preview?.title || block.url}</strong>
      {block.preview?.description && <span>{block.preview.description}</span>}
      <small>{block.url}</small>
    </div>}
    {'caption' in block && block.caption && <p className="body-media-caption">{block.caption}</p>}
    {selected && <div className="body-media-fields">
      {block.type === 'image' && <label>대체 텍스트
        <input value={block.alt ?? ''} maxLength={2000} onChange={event => updateAttributes({ block: { ...block, alt: event.target.value } })} /></label>}
      {block.type === 'linkPreview'
        ? <label>카드 제목
          <input value={block.preview?.title ?? ''} maxLength={2000} onChange={event => updateAttributes({ block: { ...block, preview: { ...block.preview, title: event.target.value } } })} /></label>
        : <label>캡션
          <input value={block.caption ?? ''} maxLength={2000} onChange={event => updateAttributes({ block: { ...block, caption: event.target.value } })} /></label>}
    </div>}
  </NodeViewWrapper>;
}

const CmsMedia = Node.create({
  name: 'cmsMedia',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes: () => ({ block: { default: null } }),
  parseHTML: () => [],
  renderHTML: () => ['div', { 'data-cms-media': '' }],
  addNodeView: () => ReactNodeViewRenderer(MediaView),
});

// Keeps every top-level node's block id unique so saved documents pass the server's id check.
const BlockIdentity = Extension.create({
  name: 'blockIdentity',
  addProseMirrorPlugins: () => [new Plugin({
    appendTransaction(transactions, _oldState, state) {
      if (!transactions.some(tr => tr.docChanged)) return null;
      const tr = state.tr;
      const ids = new Set<string>();
      state.doc.forEach((node, pos) => {
        if (node.type.name === 'cmsMedia') {
          const block = node.attrs.block as MediaBlock;
          const id = ids.has(block.id) ? newId() : block.id;
          if (id !== block.id) tr.setNodeMarkup(pos, undefined, { block: { ...block, id } });
          ids.add(id);
        } else {
          const id = !node.attrs.cmsBlockId || ids.has(node.attrs.cmsBlockId) ? newId() : node.attrs.cmsBlockId;
          if (id !== node.attrs.cmsBlockId) tr.setNodeMarkup(pos, undefined, { ...node.attrs, cmsBlockId: id });
          ids.add(id);
        }
      });
      return tr.docChanged ? tr : null;
    },
  })],
  addGlobalAttributes: () => [{
    types: ['paragraph', 'heading', 'bulletList', 'orderedList', 'blockquote', 'codeBlock'],
    attributes: { cmsBlockId: { default: null, rendered: false } },
  }],
});

const EditorKeyboard = Extension.create({
  name: 'editorKeyboard',
  priority: 1_000,
  addKeyboardShortcuts() {
    return {
      Tab: () => {
        if (this.editor.state.selection instanceof NodeSelection) return true;
        if (this.editor.isActive('listItem')) this.editor.commands.sinkListItem('listItem');
        else this.editor.commands.insertContent('\t');
        return true;
      },
      'Shift-Tab': () => {
        if (this.editor.state.selection instanceof NodeSelection) return true;
        if (this.editor.isActive('listItem')) this.editor.commands.liftListItem('listItem');
        else {
          const { from, empty } = this.editor.state.selection;
          if (empty && from > 1 && this.editor.state.doc.textBetween(from - 1, from) === '\t') this.editor.commands.deleteRange({ from: from - 1, to: from });
        }
        return true;
      },
      Enter: () => {
        const { selection } = this.editor.state;
        if (selection instanceof NodeSelection && selection.node.type.name === 'cmsMedia') return this.editor.commands.insertContentAt(selection.to, { type: 'paragraph' });
        return false;
      },
    };
  },
});

// The API supports inline-only quotes; restrict their editable content accordingly.
const extensions = [
  StarterKit.configure({ horizontalRule: false, underline: false, link: { openOnClick: false }, blockquote: false }),
  Node.create({ name: 'blockquote', group: 'block', content: 'paragraph+', parseHTML: () => [{ tag: 'blockquote' }], renderHTML: () => ['blockquote', 0] }),
  CmsMedia,
  BlockIdentity,
  EditorKeyboard,
];

function youtubeId(url: URL): string | null {
  if (!['youtu.be', 'youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)) return null;
  const parts = url.pathname.split('/').filter(Boolean);
  const id = url.hostname === 'youtu.be' ? parts[0] : url.pathname === '/watch' ? url.searchParams.get('v') : ['embed', 'shorts', 'live'].includes(parts[0]) ? parts[1] : null;
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

// Tiptap keeps an empty paragraph after a trailing media block; it is not content, so it is not saved.
function withoutTrailingEmpty(document: ContentBlockDocument | undefined): ContentBlockDocument | undefined {
  if (!document) return document;
  const blocks = [...document.blocks];
  const last = blocks.at(-1);
  if (last?.type === 'richText' && last.doc.content.every(node => node.type === 'paragraph' && !node.content?.length)) blocks.pop();
  return blocks.length ? { ...document, blocks } : undefined;
}

type Props = { value?: ContentBlockDocument; media?: MediaMap; onChange: (value?: ContentBlockDocument) => void; onBusyChange?: (busy: boolean) => void; onMedia?: (uid: string, url: string) => void };
type UrlMode = 'link' | 'youtube' | 'card' | null;

export function BlocksEditor({ value, media = {}, onChange, onBusyChange, onMedia }: Props) {
  const [error, setError] = useState('');
  const emitted = useRef(JSON.stringify(value));
  const editor = useEditor({
    extensions,
    content: blockDocumentToEditor(value),
    // Render only in the browser: avoids hydration mismatches in the Next.js server render.
    immediatelyRender: false,
    editorProps: { attributes: { class: 'body-document', role: 'textbox', 'aria-label': '본문', 'aria-multiline': 'true' } },
    onUpdate: ({ editor: current }) => {
      try {
        const document = withoutTrailingEmpty(editorToBlockDocument(current.getJSON()));
        emitted.current = JSON.stringify(document);
        setError('');
        onChange(document);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : '본문을 변환하지 못했습니다.');
      }
    },
  });
  useEffect(() => {
    const serialized = JSON.stringify(value);
    if (editor && serialized !== emitted.current) {
      editor.commands.setContent(blockDocumentToEditor(value), { emitUpdate: false });
      emitted.current = serialized;
    }
  }, [value, editor]);
  // With immediatelyRender: false the editor is null on the first render; the toolbar mounts once it exists
  // so its state subscription starts with a live editor.
  if (!editor) return <p className="admin-help">본문 편집기를 불러오는 중…</p>;
  return <EditorShell editor={editor} media={media} value={value} error={error} setError={setError} onBusyChange={onBusyChange} onMedia={onMedia} />;
}

type ShellProps = { editor: Editor; media: MediaMap; value?: ContentBlockDocument; error: string; setError: (message: string) => void; onBusyChange?: (busy: boolean) => void; onMedia?: (uid: string, url: string) => void };

function EditorShell({ editor, media, value, error, setError, onBusyChange, onMedia }: ShellProps) {
  const [uploading, setUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const inFlight = useRef(false);
  const [urlMode, setUrlMode] = useState<UrlMode>(null);
  const [url, setUrl] = useState('');
  const [cardTitle, setCardTitle] = useState('');
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      if (!current) return null;
      const names: Record<string, string> = { paragraph: '문단', heading: '제목', bulletList: '목록', orderedList: '번호 목록', blockquote: '인용', codeBlock: '코드' };
      const items: { pos: number; size: number; label: string }[] = [];
      current.state.doc.forEach((node, pos, index) => {
        const block = node.attrs.block as MediaBlock | undefined;
        const kind = block ? { image: '이미지', video: '동영상', linkPreview: '링크 카드' }[block.type] : names[node.type.name] ?? '문단';
        items.push({ pos, size: node.nodeSize, label: `${index + 1}. ${kind} ${node.textContent.slice(0, 28)}` });
      });
      const from = current.state.selection.from;
      return {
        items,
        index: Math.max(0, items.findIndex(item => from >= item.pos && from < item.pos + item.size)),
        bold: current.isActive('bold'), italic: current.isActive('italic'), strike: current.isActive('strike'), code: current.isActive('code'),
        bullet: current.isActive('bulletList'), ordered: current.isActive('orderedList'), quote: current.isActive('blockquote'), codeBlock: current.isActive('codeBlock'),
        heading: current.isActive('heading') ? String(current.getAttributes('heading').level) : 'paragraph',
        canUndo: current.can().undo(), canRedo: current.can().redo(),
      };
    },
  });
  if (!state) return <p className="admin-help">본문 편집기를 불러오는 중…</p>;

  const selected = state.items[state.index];
  const select = (index: number) => {
    const item = state.items[index];
    if (item) editor.chain().focus().setNodeSelection(item.pos).run();
  };
  const move = (offset: number) => {
    const target = state.items[state.index + offset];
    if (!selected || !target) return;
    const node = editor.state.doc.nodeAt(selected.pos)!;
    const position = offset < 0 ? target.pos : target.pos + target.size - selected.size;
    const tr = closeHistory(editor.state.tr).delete(selected.pos, selected.pos + selected.size).insert(position, node);
    tr.setSelection(NodeSelection.create(tr.doc, position));
    editor.view.dispatch(tr.scrollIntoView());
    editor.view.focus();
  };
  const insert = (block: MediaBlock) => {
    editor.view.dispatch(closeHistory(editor.state.tr));
    const node = { type: 'cmsMedia', attrs: { block } };
    const { $from } = editor.state.selection;
    // Keep attachments at the document root, including when the cursor is in a list.
    editor.chain().focus().insertContentAt($from.depth > 1 ? $from.after(1) : editor.state.selection.to, node).run();
  };
  const uploadImage = async (file: File) => {
    if (inFlight.current) return;
    const invalid = imageInputError(file.size, file.type);
    if (invalid) { setError(invalid); return; } // Fail before sending any bytes.
    inFlight.current = true;
    setUploading(true); onBusyChange?.(true); setError(''); setUploadMessage('이미지 업로드 중…');
    try {
      const response = await fetch('/admin/api/media/upload', {
        method: 'POST', headers: { 'content-type': file.type }, body: file,
        credentials: 'same-origin', signal: AbortSignal.timeout(45_000),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error || (response.status === 413 ? '이미지는 4MB 이하만 업로드할 수 있습니다.' : '이미지 업로드에 실패했습니다. 잠시 후 다시 시도해 주세요.'));
      if (!result) throw new Error('이미지 응답을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.');
      if (typeof result.mediaUid !== 'string' || typeof result.url !== 'string') throw new Error('이미지 응답을 확인하지 못했습니다.');
      onMedia?.(result.mediaUid, result.url);
      insert({ id: newId(), type: 'image', mediaUid: result.mediaUid, alt: file.name.replace(/\.[^.]+$/, '').slice(0, 2000) });
      setUploadMessage('이미지를 추가했습니다. 글을 저장하면 연결됩니다.');
    } catch (cause) {
      setUploadMessage('');
      setError(cause instanceof Error ? cause.message : '이미지 업로드에 실패했습니다.');
    } finally { inFlight.current = false; setUploading(false); onBusyChange?.(false); }
  };
  const submitUrl = () => {
    try {
      const parsed = new URL(url.trim());
      if (!['http:', 'https:', ...(urlMode === 'link' ? ['mailto:'] : [])].includes(parsed.protocol)) throw new Error('사용할 수 없는 URL입니다.');
      if (urlMode === 'link') editor.chain().focus().extendMarkRange('link').setLink({ href: parsed.href }).run();
      else if (urlMode === 'youtube') {
        const videoId = youtubeId(parsed);
        if (!videoId) throw new Error('YouTube 동영상 주소를 확인해 주세요.');
        insert({ id: newId(), type: 'video', source: { kind: 'youtube', url: parsed.href, videoId } });
      } else {
        const title = cardTitle.trim();
        insert({ id: newId(), type: 'linkPreview', url: parsed.href, ...(title ? { preview: { title } } : {}) });
      }
      setUrlMode(null);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error && cause.message !== 'Invalid URL' ? cause.message : 'URL을 확인해 주세요.');
    }
  };
  const openUrl = (mode: UrlMode) => {
    setUrlMode(mode);
    setUrl(mode === 'link' ? editor.getAttributes('link').href ?? '' : '');
    setCardTitle('');
    setError('');
  };
  const tool = (label: string, action: () => void, text: React.ReactNode, active = false, disabled = false) =>
    <button type="button" title={label} aria-label={label} aria-pressed={active} disabled={disabled}
      onMouseDown={event => event.preventDefault()} onClick={action} className={`body-tool${active ? ' is-active' : ''}`}>{text}</button>;
  const validation = value ? ContentBlockDocumentSchema.safeParse(value) : null;

  return <div className="body-editor-wrap">
    <div className="body-editor">
      <div className="body-toolbar" role="toolbar" aria-label="본문 서식과 삽입">
        <select aria-label="텍스트 스타일" value={state.heading} onChange={event => event.target.value === 'paragraph'
          ? editor.chain().focus().setParagraph().run()
          : editor.chain().focus().setHeading({ level: Number(event.target.value) as 1 | 2 | 3 }).run()}>
          <option value="paragraph">본문</option>
          {[1, 2, 3, 4, 5, 6].map(level => <option key={level} value={level}>제목 {level}</option>)}
        </select>
        {tool('굵게', () => editor.chain().focus().toggleBold().run(), <b>B</b>, state.bold)}
        {tool('기울임', () => editor.chain().focus().toggleItalic().run(), <i>I</i>, state.italic)}
        {tool('취소선', () => editor.chain().focus().toggleStrike().run(), <s>S</s>, state.strike)}
        {tool('인라인 코드', () => editor.chain().focus().toggleCode().run(), <code>{'<>'}</code>, state.code)}
        <span className="body-divider" />
        {tool('글머리 목록', () => editor.chain().focus().toggleBulletList().run(), '•', state.bullet)}
        {tool('번호 목록', () => editor.chain().focus().toggleOrderedList().run(), '1.', state.ordered)}
        {tool('인용', () => editor.chain().focus().toggleWrap('blockquote').run(), '❝', state.quote)}
        {tool('코드 블록', () => editor.chain().focus().toggleCodeBlock().run(), '{ }', state.codeBlock)}
        {tool('링크', () => openUrl('link'), '링크')}
        <span className="body-divider" />
        <input ref={fileInput} type="file" accept={IMAGE_TYPES.join(',')} hidden aria-label="업로드할 이미지" onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void uploadImage(file); }} />
        {tool('이미지 업로드 (최대 4MB)', () => fileInput.current?.click(), uploading ? '업로드 중…' : '이미지', false, uploading)}
        {tool('YouTube 삽입', () => openUrl('youtube'), 'YouTube')}
        {tool('링크 카드 삽입', () => openUrl('card'), '링크 카드')}
        <span className="body-spacer" />
        {tool('실행 취소', () => editor.chain().focus().undo().run(), '↶', false, !state.canUndo)}
        {tool('다시 실행', () => editor.chain().focus().redo().run(), '↷', false, !state.canRedo)}
      </div>
      {urlMode && <div className="body-urlbar">
        <input autoFocus aria-label={urlMode === 'youtube' ? 'YouTube URL' : '링크 URL'} placeholder="https://…" value={url}
          onChange={event => setUrl(event.target.value)}
          onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); submitUrl(); } if (event.key === 'Escape') setUrlMode(null); }} />
        {urlMode === 'card' && <input aria-label="카드 제목(선택)" placeholder="카드 제목(선택)" value={cardTitle} maxLength={2000}
          onChange={event => setCardTitle(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); submitUrl(); } }} />}
        <button type="button" className="body-tool" disabled={!url.trim()} onClick={submitUrl}>삽입</button>
        {urlMode === 'link' && <button type="button" className="body-tool" onClick={() => { editor.chain().focus().extendMarkRange('link').unsetLink().run(); setUrlMode(null); }}>링크 해제</button>}
        <button type="button" className="body-tool" onClick={() => setUrlMode(null)}>닫기</button>
      </div>}
      <div className="body-outline">
        <select aria-label="요소 선택" value={state.index} onChange={event => select(Number(event.target.value))}>
          {state.items.map((item, index) => <option key={index} value={index}>{item.label}</option>)}
        </select>
        {tool('선택 요소 위로 이동', () => move(-1), '↑', false, state.index === 0)}
        {tool('선택 요소 아래로 이동', () => move(1), '↓', false, state.index === state.items.length - 1)}
        {tool('선택 요소 삭제', () => {
          if (!selected) return;
          editor.view.dispatch(closeHistory(editor.state.tr).delete(selected.pos, selected.pos + selected.size));
          editor.view.focus();
        }, '삭제')}
      </div>
      <MediaContext.Provider value={media}><EditorContent editor={editor} /></MediaContext.Provider>
      <div className="body-status"><span>Enter 새 줄 · Tab 들여쓰기 · Shift+Tab 내어쓰기 · 이미지 최대 4MB</span><span>{editor.state.doc.textContent.length.toLocaleString()}자</span></div>
    </div>
    {uploadMessage && <p className="admin-help" role="status">{uploadMessage}</p>}
    {error && <p className="admin-alert" role="alert">{error}</p>}
    {validation && !validation.success && <p className="admin-alert" role="alert">본문 형식을 확인해 주세요: {validation.error.issues[0]?.message}</p>}
  </div>;
}
