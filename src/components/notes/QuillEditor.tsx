'use client';

import { useEffect, useRef, forwardRef, useImperativeHandle, useState } from 'react';
import 'quill/dist/quill.snow.css';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Image as ImageIcon, Link2, Upload, Video } from 'lucide-react';
import { findUrlsInText, normalizeVideoUrl } from '@/lib/workspace-helpers';

interface QuillEditorProps {
  value?: string;
  onChange?: (content: string) => void;
  placeholder?: string;
  className?: string;
  readOnly?: boolean;
}

export interface QuillEditorRef {
  getContent: () => string;
  setContent: (content: string) => void;
}

export const QuillEditor = forwardRef<QuillEditorRef, QuillEditorProps>(
  ({ value = '', onChange, placeholder = 'Start writing...', className = '', readOnly = false }, ref) => {
    const editorRef = useRef<HTMLDivElement>(null);
    const quillRef = useRef<any>(null);
    const savedRangeRef = useRef<{ index: number; length: number } | null>(null);
    const isSyncingRef = useRef(false);
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;

    // Image modal state
    const [isImageModalOpen, setIsImageModalOpen] = useState(false);
    const [imageUrlInput, setImageUrlInput] = useState('');
    const [imageError, setImageError] = useState('');

    // Video modal state
    const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);
    const [videoUrlInput, setVideoUrlInput] = useState('');
    const [videoError, setVideoError] = useState('');

    useImperativeHandle(ref, () => ({
      getContent: () => quillRef.current?.root.innerHTML || '',
      setContent: (content: string) => {
        if (quillRef.current) {
          quillRef.current.root.innerHTML = content;
        }
      },
    }));

    const autoLinkUrls = (quill: any, onlyCompletedWords: boolean) => {
      if (!quill || isSyncingRef.current) return;
      const text: string = quill.getText();
      if (!text) return;

      isSyncingRef.current = true;
      try {
        const matches = findUrlsInText(text, onlyCompletedWords);
        for (const match of matches) {
          const currentFormat = quill.getFormat(match.startIndex, match.text.length);
          if (!currentFormat.link) {
            quill.formatText(match.startIndex, match.text.length, 'link', match.href, 'silent');
          }
        }
      } finally {
        isSyncingRef.current = false;
      }
    };

    useEffect(() => {
      if (!editorRef.current) return;
      let isMounted = true;

      const initQuill = async () => {
        const QuillModule = await import('quill');
        const Quill = QuillModule.default;

        if (!isMounted || !editorRef.current || quillRef.current) return;

        // Clear any leftover DOM in strict mode
        editorRef.current.innerHTML = '';

        const toolbarOptions = [
          ['bold', 'italic', 'underline'],
          [{ list: 'bullet' }, { list: 'ordered' }, { list: 'check' }],
          [{ align: [] }],
          ['blockquote'],
          ['image', 'video'],
        ];

        const quill = new Quill(editorRef.current, {
          theme: 'snow',
          readOnly,
          placeholder,
          modules: {
            toolbar: readOnly
              ? false
              : {
                  container: toolbarOptions,
                  handlers: {
                    image: () => {
                      savedRangeRef.current = quill.getSelection(true) || { index: quill.getLength() - 1, length: 0 };
                      setImageUrlInput('');
                      setImageError('');
                      setIsImageModalOpen(true);
                    },
                    video: () => {
                      savedRangeRef.current = quill.getSelection(true) || { index: quill.getLength() - 1, length: 0 };
                      setVideoUrlInput('');
                      setVideoError('');
                      setIsVideoModalOpen(true);
                    },
                  },
                },
          },
        });

        if (value) {
          quill.clipboard.dangerouslyPasteHTML(value, 'silent');
        }

        quill.on('text-change', (_delta: any, _oldDelta: any, source: string) => {
          if (source === 'user') {
            autoLinkUrls(quill, true);
          }
          const html = quill.root.innerHTML;
          onChangeRef.current?.(html);
        });

        // Also detect trailing URL on blur
        quill.root.addEventListener('blur', () => {
          autoLinkUrls(quill, false);
          onChangeRef.current?.(quill.root.innerHTML);
        });

        // Also detect links immediately after paste
        quill.root.addEventListener('paste', () => {
          setTimeout(() => {
            autoLinkUrls(quill, false);
            onChangeRef.current?.(quill.root.innerHTML);
          }, 0);
        });

        quillRef.current = quill;
      };

      initQuill();

      return () => {
        isMounted = false;
        quillRef.current = null;
      };
    }, []);

    useEffect(() => {
      if (quillRef.current && value !== undefined && value !== quillRef.current.root.innerHTML) {
        const selection = quillRef.current.getSelection();
        quillRef.current.clipboard.dangerouslyPasteHTML(value || '', 'silent');
        if (selection) {
          try {
            quillRef.current.setSelection(selection);
          } catch {
            // ignore out-of-bounds selection restore
          }
        }
      }
    }, [value]);

    useEffect(() => {
      if (quillRef.current) {
        quillRef.current.enable(!readOnly);
      }
    }, [readOnly]);

    const insertImageIntoEditor = (src: string) => {
      const quill = quillRef.current;
      if (!quill) return;
      const range = savedRangeRef.current || { index: Math.max(0, quill.getLength() - 1), length: 0 };
      quill.insertEmbed(range.index, 'image', src, 'user');
      quill.setSelection(range.index + 1, 0, 'silent');
      onChangeRef.current?.(quill.root.innerHTML);
      setIsImageModalOpen(false);
    };

    const handleImageUrlSubmit = () => {
      const trimmed = imageUrlInput.trim();
      if (!trimmed) {
        setImageError('Please enter an image URL.');
        return;
      }
      try {
        const normalized = trimmed.startsWith('http://') || trimmed.startsWith('https://')
          ? trimmed
          : `https://${trimmed}`;
        new URL(normalized);
        insertImageIntoEditor(normalized);
      } catch {
        setImageError('Please enter a valid image URL.');
      }
    };

    const handleImageFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        setImageError('Please choose a valid image file.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          insertImageIntoEditor(reader.result);
        }
      };
      reader.readAsDataURL(file);
    };

    const handleVideoUrlSubmit = () => {
      const trimmed = videoUrlInput.trim();
      if (!trimmed) {
        setVideoError('Please enter a video link.');
        return;
      }
      try {
        const embedUrl = normalizeVideoUrl(trimmed);
        new URL(embedUrl);
        const quill = quillRef.current;
        if (!quill) return;
        const range = savedRangeRef.current || { index: Math.max(0, quill.getLength() - 1), length: 0 };
        quill.insertEmbed(range.index, 'video', embedUrl, 'user');
        quill.setSelection(range.index + 1, 0, 'silent');
        onChangeRef.current?.(quill.root.innerHTML);
        setIsVideoModalOpen(false);
      } catch {
        setVideoError('Please enter a valid video URL.');
      }
    };

    return (
      <>
        <div className={`quill-wrapper ${readOnly ? 'readonly' : ''} ${className}`}>
          <div ref={editorRef} />
          <style jsx global>{`
            .quill-wrapper {
              height: auto;
              min-height: 320px;
              display: flex;
              flex-direction: column;
              width: 100%;
            }
            .quill-wrapper .ql-toolbar,
            .quill-wrapper .ql-toolbar.ql-snow {
              background: hsl(var(--muted));
              border: none !important;
              border-top-left-radius: 0.5rem;
              border-top-right-radius: 0.5rem;
              outline: none;
              position: sticky;
              top: 0;
              z-index: 5;
            }
            .quill-wrapper .ql-container,
            .quill-wrapper .ql-container.ql-snow {
              height: auto;
              min-height: 280px;
              font-size: 16px;
              border: none !important;
              outline: none;
              border-bottom-left-radius: 0.5rem;
              border-bottom-right-radius: 0.5rem;
            }
            .quill-wrapper .ql-editor {
              min-height: 280px;
              height: auto;
              padding: 14px 16px;
              border: none;
              outline: none;
              overflow-wrap: break-word;
              word-break: break-word;
              line-height: 1.65;
            }
            .quill-wrapper .ql-editor:focus {
              outline: none;
              border: none;
            }
            .quill-wrapper .ql-editor a {
              color: hsl(var(--primary));
              text-decoration: underline;
            }
            .quill-wrapper .ql-editor blockquote {
              border-left: 4px solid hsl(var(--primary));
              padding-left: 14px;
              margin: 10px 0;
              color: hsl(var(--muted-foreground));
              font-style: italic;
            }
            .quill-wrapper .ql-editor img {
              width: 100%;
              max-width: 100%;
              height: 320px;
              object-fit: contain;
              background: hsl(var(--muted) / 0.35);
              border-radius: 0.5rem;
              margin: 0.75rem 0;
              display: block;
            }
            .quill-wrapper .ql-editor iframe.ql-video,
            .quill-wrapper .ql-editor video {
              width: 100%;
              max-width: 100%;
              height: 340px;
              border-radius: 0.5rem;
              margin: 0.75rem 0;
              display: block;
            }
            .quill-wrapper .ql-editor li[data-list="checked"] {
              text-decoration: line-through;
              opacity: 0.65;
            }
            .quill-wrapper .ql-editor li[data-list="checked"] > .ql-ui,
            .quill-wrapper .ql-editor li[data-list="unchecked"] > .ql-ui {
              cursor: pointer;
              color: hsl(var(--primary));
            }
            .quill-wrapper.readonly .ql-toolbar {
              display: none;
            }
            .quill-wrapper.readonly .ql-container {
              border: none;
              outline: none;
            }
            .quill-wrapper.readonly .ql-editor {
              padding: 0;
              border: none;
              outline: none;
            }

            /* Dark mode support */
            .dark .ql-toolbar {
              background: hsl(var(--muted));
            }
            .dark .ql-stroke {
              stroke: hsl(var(--foreground));
            }
            .dark .ql-fill {
              fill: hsl(var(--foreground));
            }
            .dark .ql-picker-label {
              color: hsl(var(--foreground));
            }
            .dark .ql-editor.ql-blank::before {
              color: hsl(var(--muted-foreground));
            }
          `}</style>
        </div>

        {/* Image Insert Dialog (Upload or Link) */}
        <Dialog open={isImageModalOpen} onOpenChange={setIsImageModalOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <ImageIcon className="h-5 w-5 text-primary" />
                Insert Image
              </DialogTitle>
              <DialogDescription>
                Upload an image from your device or paste an image URL.
              </DialogDescription>
            </DialogHeader>
            <Tabs defaultValue="upload" className="w-full">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="upload" className="gap-1.5">
                  <Upload className="h-4 w-4" />
                  Upload
                </TabsTrigger>
                <TabsTrigger value="link" className="gap-1.5">
                  <Link2 className="h-4 w-4" />
                  By Link
                </TabsTrigger>
              </TabsList>
              <TabsContent value="upload" className="space-y-4 pt-4">
                <div className="space-y-2">
                  <Label htmlFor="quill-image-upload">Choose Image File</Label>
                  <Input
                    id="quill-image-upload"
                    type="file"
                    accept="image/*"
                    onChange={handleImageFileUpload}
                  />
                </div>
                {imageError && <p className="text-sm text-destructive">{imageError}</p>}
              </TabsContent>
              <TabsContent value="link" className="space-y-4 pt-4">
                <div className="space-y-2">
                  <Label htmlFor="quill-image-url">Image URL</Label>
                  <Input
                    id="quill-image-url"
                    placeholder="https://example.com/photo.jpg"
                    value={imageUrlInput}
                    onChange={(e) => {
                      setImageUrlInput(e.target.value);
                      setImageError('');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleImageUrlSubmit();
                      }
                    }}
                  />
                  {imageError && <p className="text-sm text-destructive">{imageError}</p>}
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setIsImageModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="button" onClick={handleImageUrlSubmit}>
                    Insert Image
                  </Button>
                </DialogFooter>
              </TabsContent>
            </Tabs>
          </DialogContent>
        </Dialog>

        {/* Video Insert Dialog (By Link) */}
        <Dialog open={isVideoModalOpen} onOpenChange={setIsVideoModalOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Video className="h-5 w-5 text-primary" />
                Insert Video by Link
              </DialogTitle>
              <DialogDescription>
                Paste a YouTube, Vimeo, or embeddable video URL.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="quill-video-url">Video URL</Label>
                <Input
                  id="quill-video-url"
                  placeholder="https://www.youtube.com/watch?v=..."
                  value={videoUrlInput}
                  onChange={(e) => {
                    setVideoUrlInput(e.target.value);
                    setVideoError('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleVideoUrlSubmit();
                    }
                  }}
                />
                {videoError && <p className="text-sm text-destructive">{videoError}</p>}
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsVideoModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="button" onClick={handleVideoUrlSubmit}>
                  Insert Video
                </Button>
              </DialogFooter>
            </div>
          </DialogContent>
        </Dialog>
      </>
    );
  }
);

QuillEditor.displayName = 'QuillEditor';