import React, { useEffect, useRef } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';
import {
    Bold,
    Code2,
    Heading2,
    Heading3,
    ImagePlus,
    Italic,
    Link2,
    List,
    ListOrdered,
    Quote,
    Redo2,
    RemoveFormatting,
    Strikethrough,
    Underline as UnderlineIcon,
    Undo2,
} from 'lucide-react';
import { sanitizeRichHtml } from '../../utils/sanitizeHtml';
import { cn } from '../../lib/cn';

interface JournalEditorProps {
    value: string;
    onEditorChange: (content: string) => void;
    placeholder?: string;
    height?: number;
    readOnly?: boolean;
}

interface ToolbarBtnProps {
    active?: boolean;
    disabled?: boolean;
    title: string;
    onClick: () => void;
    children: React.ReactNode;
}

const ToolbarBtn: React.FC<ToolbarBtnProps> = ({
    active = false,
    disabled = false,
    title,
    onClick,
    children,
}) => (
    <button
        type="button"
        onMouseDown={(e) => {
            e.preventDefault();
            if (!disabled) onClick();
        }}
        disabled={disabled}
        title={title}
        aria-label={title}
        aria-pressed={active}
        className={cn(
            'inline-flex h-7 w-7 items-center justify-center rounded-md text-xs transition-colors cursor-pointer',
            'disabled:opacity-35 disabled:cursor-not-allowed',
            active
                ? 'bg-accent/20 text-accent-fg border border-accent/35'
                : 'text-fg-muted hover:text-fg hover:bg-surface-2 border border-transparent',
        )}
    >
        {children}
    </button>
);

export const JournalEditor: React.FC<JournalEditorProps> = ({
    value,
    onEditorChange,
    placeholder = 'Escreva as notas técnicas e emocionais desta operação...',
    height = 300,
    readOnly = false,
}) => {
    const lastHtmlRef = useRef<string>(value || '');

    const editor = useEditor({
        editable: !readOnly,
        extensions: [
            StarterKit.configure({
                heading: { levels: [2, 3] },
            }),
            Underline,
            Link.configure({
                openOnClick: false,
                autolink: true,
                HTMLAttributes: {
                    rel: 'noopener noreferrer',
                    target: '_blank',
                    class: 'text-accent-fg underline underline-offset-2',
                },
            }),
            Image.configure({
                inline: false,
                HTMLAttributes: {
                    class: 'my-3.5 mx-auto block max-w-[92%] h-auto rounded-xl border border-accent/35',
                },
            }),
            Placeholder.configure({
                placeholder,
                emptyEditorClass:
                    'before:content-[attr(data-placeholder)] before:text-fg-subtle before:float-left before:h-0 before:pointer-events-none',
            }),
        ],
        content: value ? sanitizeRichHtml(value) : '',
        onUpdate: ({ editor: ed }) => {
            const html = ed.getHTML();
            const normalized = html === '<p></p>' ? '' : html;
            lastHtmlRef.current = normalized;
            onEditorChange(normalized);
        },
        editorProps: {
            attributes: {
                class: cn(
                    'w-full px-4 py-3 text-sm leading-relaxed text-fg focus:outline-none',
                    '[&_h2]:text-base [&_h2]:font-bold [&_h2]:text-fg [&_h2]:mt-3 [&_h2]:mb-1.5',
                    '[&_h3]:text-sm [&_h3]:font-semibold [&_h3]:text-fg [&_h3]:mt-2.5 [&_h3]:mb-1',
                    '[&_p]:my-1.5 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5',
                    '[&_li]:my-0.5 [&_blockquote]:my-2.5 [&_blockquote]:border-l-2 [&_blockquote]:border-accent/60 [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:text-fg-muted',
                    '[&_pre]:my-2.5 [&_pre]:rounded-lg [&_pre]:bg-canvas [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-xs [&_code]:rounded [&_code]:bg-surface-2 [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs',
                ),
            },
        },
    });

    useEffect(() => {
        if (!editor) return;
        const incoming = value || '';
        if (incoming === lastHtmlRef.current) return;
        const safeIncoming = incoming ? sanitizeRichHtml(incoming) : '';
        const current = editor.getHTML() === '<p></p>' ? '' : editor.getHTML();
        if (safeIncoming !== current) {
            lastHtmlRef.current = incoming;
            editor.commands.setContent(safeIncoming, false);
        }
    }, [editor, value]);

    useEffect(() => {
        if (editor) {
            editor.setEditable(!readOnly);
        }
    }, [editor, readOnly]);

    const handleInsertLink = () => {
        if (!editor) return;
        const prev = editor.getAttributes('link')?.href || '';
        const url = window.prompt('URL do link (https://...):', prev);
        if (url === null) return;
        const trimmed = url.trim();
        if (!trimmed) {
            editor.chain().focus().extendMarkRange('link').unsetLink().run();
            return;
        }
        if (!/^https?:\/\//i.test(trimmed)) return;
        editor.chain().focus().extendMarkRange('link').setLink({ href: trimmed }).run();
    };

    const handleInsertImage = () => {
        if (!editor) return;
        const url = window.prompt('URL da imagem (https://...):');
        if (!url) return;
        const trimmed = url.trim();
        if (!/^https?:\/\//i.test(trimmed)) return;
        editor.chain().focus().setImage({ src: trimmed }).run();
    };

    return (
        <div className="rounded-xl overflow-hidden border border-line-strong bg-surface">
            {!readOnly && (
                <div className="flex flex-wrap items-center gap-0.5 border-b border-line bg-surface-2/60 px-2 py-1.5">
                    <ToolbarBtn
                        title="Desfazer"
                        disabled={!editor?.can().undo()}
                        onClick={() => editor?.chain().focus().undo().run()}
                    >
                        <Undo2 size={14} />
                    </ToolbarBtn>
                    <ToolbarBtn
                        title="Refazer"
                        disabled={!editor?.can().redo()}
                        onClick={() => editor?.chain().focus().redo().run()}
                    >
                        <Redo2 size={14} />
                    </ToolbarBtn>

                    <span className="mx-1 h-4 w-px bg-line" aria-hidden />

                    <ToolbarBtn
                        title="Título H2"
                        active={Boolean(editor?.isActive('heading', { level: 2 }))}
                        onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
                    >
                        <Heading2 size={14} />
                    </ToolbarBtn>
                    <ToolbarBtn
                        title="Subtítulo H3"
                        active={Boolean(editor?.isActive('heading', { level: 3 }))}
                        onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
                    >
                        <Heading3 size={14} />
                    </ToolbarBtn>

                    <span className="mx-1 h-4 w-px bg-line" aria-hidden />

                    <ToolbarBtn
                        title="Negrito"
                        active={Boolean(editor?.isActive('bold'))}
                        onClick={() => editor?.chain().focus().toggleBold().run()}
                    >
                        <Bold size={14} />
                    </ToolbarBtn>
                    <ToolbarBtn
                        title="Itálico"
                        active={Boolean(editor?.isActive('italic'))}
                        onClick={() => editor?.chain().focus().toggleItalic().run()}
                    >
                        <Italic size={14} />
                    </ToolbarBtn>
                    <ToolbarBtn
                        title="Sublinhado"
                        active={Boolean(editor?.isActive('underline'))}
                        onClick={() => editor?.chain().focus().toggleUnderline().run()}
                    >
                        <UnderlineIcon size={14} />
                    </ToolbarBtn>
                    <ToolbarBtn
                        title="Rasurado"
                        active={Boolean(editor?.isActive('strike'))}
                        onClick={() => editor?.chain().focus().toggleStrike().run()}
                    >
                        <Strikethrough size={14} />
                    </ToolbarBtn>

                    <span className="mx-1 h-4 w-px bg-line" aria-hidden />

                    <ToolbarBtn
                        title="Lista com marcadores"
                        active={Boolean(editor?.isActive('bulletList'))}
                        onClick={() => editor?.chain().focus().toggleBulletList().run()}
                    >
                        <List size={14} />
                    </ToolbarBtn>
                    <ToolbarBtn
                        title="Lista numerada"
                        active={Boolean(editor?.isActive('orderedList'))}
                        onClick={() => editor?.chain().focus().toggleOrderedList().run()}
                    >
                        <ListOrdered size={14} />
                    </ToolbarBtn>
                    <ToolbarBtn
                        title="Citação"
                        active={Boolean(editor?.isActive('blockquote'))}
                        onClick={() => editor?.chain().focus().toggleBlockquote().run()}
                    >
                        <Quote size={14} />
                    </ToolbarBtn>
                    <ToolbarBtn
                        title="Bloco de código"
                        active={Boolean(editor?.isActive('codeBlock'))}
                        onClick={() => editor?.chain().focus().toggleCodeBlock().run()}
                    >
                        <Code2 size={14} />
                    </ToolbarBtn>

                    <span className="mx-1 h-4 w-px bg-line" aria-hidden />

                    <ToolbarBtn
                        title="Inserir link"
                        active={Boolean(editor?.isActive('link'))}
                        onClick={handleInsertLink}
                    >
                        <Link2 size={14} />
                    </ToolbarBtn>
                    <ToolbarBtn title="Inserir imagem por URL" onClick={handleInsertImage}>
                        <ImagePlus size={14} />
                    </ToolbarBtn>
                    <ToolbarBtn
                        title="Limpar formatação"
                        onClick={() => editor?.chain().focus().unsetAllMarks().clearNodes().run()}
                    >
                        <RemoveFormatting size={14} />
                    </ToolbarBtn>
                </div>
            )}

            <div
                className="overflow-y-auto bg-canvas-subtle/40"
                style={{ minHeight: `${height}px`, maxHeight: `${Math.max(height + 180, 420)}px` }}
            >
                <EditorContent editor={editor} />
            </div>
        </div>
    );
};
