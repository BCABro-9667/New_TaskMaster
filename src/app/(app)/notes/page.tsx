'use client';

import { useMemo, useState, useEffect } from 'react';
import type { Note, User } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Plus, Search, Edit, Trash2, StickyNote as NotesIcon, Clock, MoreVertical, Printer, Lock, Unlock as UnlockIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { useForm, type SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Textarea } from '@/components/ui/textarea';
import { QuillEditor } from '@/components/notes/QuillEditor';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { format } from 'date-fns';
import { getCurrentUser } from '@/lib/client-auth';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useNotes, useUpdateNote, useDeleteNote, useNoteCategories } from '@/hooks/use-notes';
import { cn } from '@/lib/utils';
import { UnlockDialog } from '@/components/notes/UnlockDialog';
import { NoteCategoryTabs } from '@/components/notes/NoteCategoryTabs';
import { NoteCategoryModal } from '@/components/notes/NoteCategoryModal';
import { NoteCategoryActionMenu } from '@/components/notes/NoteCategoryActionMenu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { filterNotesByCategoryAndSearch } from '@/lib/workspace-helpers';
import Link from 'next/link';
import 'quill/dist/quill.snow.css';


const noteFormSchema = z.object({
  title: z.string().min(1, 'Title is required').max(100, 'Title is too long'),
  description: z.string().optional(),
  categoryId: z.string(),
});

type NoteFormValues = z.infer<typeof noteFormSchema>;

type UnlockAction = 'view' | 'remove_lock';
const CREATE_NEW_CATEGORY_VALUE = '__CREATE_NEW_NOTE_CAT__';

export default function NotesPage() {
  const currentUser: User | null = getCurrentUser();
  const { toast } = useToast();
  
  const { data: notes = [], isLoading } = useNotes(currentUser?.id);
  const { data: categories = [] } = useNoteCategories(currentUser?.id);
  const { mutate: updateNote, isPending: isUpdating } = useUpdateNote(currentUser?.id);
  const { mutate: deleteNote } = useDeleteNote(currentUser?.id);
  
  const [searchTerm, setSearchTerm] = useState('');
  const [activeCategoryId, setActiveCategoryId] = useState<string>('all');
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [isFormDialogOpen, setIsFormDialogOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<Note | null>(null);
  const [deletingNote, setDeletingNote] = useState<Note | null>(null);
  
  // State for locked notes
  const [unlockedNoteIds, setUnlockedNoteIds] = useState<Set<string>>(new Set());
  const [unlockingNote, setUnlockingNote] = useState<Note | null>(null);
  const [unlockAction, setUnlockAction] = useState<UnlockAction>('view');
  const [viewingNote, setViewingNote] = useState<Note | null>(null);
  
  const handleUnlockRequest = (note: Note, action: UnlockAction) => {
    setUnlockAction(action);
    setUnlockingNote(note);
  };
  
  const handlePinSuccess = (noteId: string) => {
    if (unlockAction === 'view') {
        setUnlockedNoteIds(prev => new Set(prev).add(noteId));
        // Removed toast notification
    } else if (unlockAction === 'remove_lock') {
        updateNote({ id: noteId, updates: { isLocked: false } }, {
            onSuccess: () => {
                setUnlockedNoteIds(prev => new Set(prev).add(noteId));
                // Removed toast notification
            },
            onError: (error) => {
                // Removed toast notification
            },
        });
    }
    setUnlockingNote(null);
  };


  const form = useForm<NoteFormValues>({
    resolver: zodResolver(noteFormSchema),
    defaultValues: {
      title: '',
      description: '',
      categoryId: 'uncategorized',
    }
  });

  const openEditDialog = (note: Note) => {
    setEditingNote(note);
    form.reset({
      title: note.title,
      description: note.description,
      categoryId: note.categoryId || 'uncategorized',
    });
    setIsFormDialogOpen(true);
  };

  const handleEditCategorySelect = (value: string) => {
    if (value === CREATE_NEW_CATEGORY_VALUE) {
      setIsCategoryModalOpen(true);
    } else {
      form.setValue('categoryId', value);
    }
  };

  const handleFormSubmit: SubmitHandler<NoteFormValues> = async (data) => {
    if (!editingNote) return;

    updateNote({ id: editingNote.id, updates: data }, {
      onError: (error: Error) => {
        toast({
          variant: 'destructive',
          title: 'Error updating note',
          description: error.message,
        });
      },
    });
    setIsFormDialogOpen(false);
  };

  const confirmDeleteNote = async () => {
    if (!deletingNote) return;
    deleteNote(deletingNote.id, {
      onSuccess: () => {
        // Removed toast notification
        setDeletingNote(null);
      },
      onError: (error) => {
        // Removed toast notification
        setDeletingNote(null);
      }
    });
  };

  const toggleLock = (note: Note) => {
    const newLockState = !note.isLocked;
    updateNote({ id: note.id, updates: { isLocked: newLockState } }, {
      onSuccess: () => {
        if (!newLockState) {
          // If we are unlocking, add to the set of unlocked notes
          setUnlockedNoteIds(prev => new Set(prev).add(note.id));
        } else {
          // If we are locking, remove from the set
          setUnlockedNoteIds(prev => {
            const newSet = new Set(prev);
            newSet.delete(note.id);
            return newSet;
          });
        }
        // Removed toast notification
      },
      onError: (error) => {
        // Removed toast notification
      },
    });
  };


  const categoryNamesById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const cat of categories) {
      map[cat.id] = cat.name;
    }
    return map;
  }, [categories]);

  const filteredNotes = useMemo(() => {
    const sortedNotes = [...notes].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    return filterNotesByCategoryAndSearch(sortedNotes, activeCategoryId, searchTerm);
  }, [notes, activeCategoryId, searchTerm]);

  const handlePrintNote = (noteId: string) => {
    const noteElement = document.getElementById(`note-${noteId}`);
    if (noteElement) {
      const onAfterPrint = () => {
        document.body.classList.remove('printing-note');
        noteElement.classList.remove('note-to-print');
        window.removeEventListener('afterprint', onAfterPrint);
      };

      window.addEventListener('afterprint', onAfterPrint);
      
      document.body.classList.add('printing-note');
      noteElement.classList.add('note-to-print');
      
      window.print();
    }
  };
  
  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-[calc(100vh-200px)]">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }

  if (!currentUser) {
     return (
      <div className="flex flex-col items-center justify-center min-h-[calc(100vh-200px)]">
        <p className="text-lg text-muted-foreground">Please log in to manage your notes.</p>
        <Button onClick={() => window.location.href = '/'} className="mt-4">Go to Homepage</Button>
      </div>
    );
  }
  
  const isSubmitting = isUpdating;

  return (
    <div className="space-y-6">
      <div className="space-y-4 no-print">
        <div className="relative flex items-center gap-3" style={{ position: 'relative', zIndex: '1' }}>
          <div className="relative flex-1 group">
            <Search className="pointer-events-none absolute left-1 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground transition-colors group-focus-within:text-primary" />
            <Input
              type="search"
              placeholder="Search notes by title or content..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-2 rounded-none border-0 border-b border-input bg-transparent shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:border-primary transition-colors"
            />
          </div>
          <Button asChild size="default" className="flex-shrink-0">
            <Link href="/notes/new">
              <Plus className="mr-2 h-5 w-5" />
              Create Note
            </Link>
          </Button>
        </div>
        <NoteCategoryTabs
          categories={categories}
          activeCategoryId={activeCategoryId}
          onCategoryChange={setActiveCategoryId}
          onAddCategory={() => setIsCategoryModalOpen(true)}
        />
      </div>
      
      {filteredNotes.length > 0 ? (
        <div className="flex flex-col gap-3 note-list-container">
          {filteredNotes.map(note => {
            const isNoteLocked = note.isLocked && !unlockedNoteIds.has(note.id);
            
            const plainDescription = (note.description || '')
              .replace(/<[^>]*>/g, ' ')
              .replace(/&nbsp;/g, ' ')
              .replace(/\s+/g, ' ')
              .trim();
            const truncatedDescription = plainDescription.length > 30 
              ? plainDescription.substring(0, 30) + '...' 
              : plainDescription;
            
            return (
              <Card 
                key={note.id} 
                id={`note-${note.id}`} 
                className="w-full bg-card/60 shadow-sm hover:-translate-y-0.5 hover:shadow-md hover:border-primary/40 transition-all duration-200 cursor-pointer printable-note-card"
                onClick={() => {
                  if (isNoteLocked) {
                    handleUnlockRequest(note, 'view');
                  } else {
                    setViewingNote(note);
                  }
                }}
              >
                <div className="flex items-center justify-between gap-4 p-4">
                  {/* Title and Description Section */}
                  <div className="flex-grow min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="text-lg font-semibold truncate printable-note-title">
                        {note.title}
                      </h3>
                      {note.categoryId && note.categoryId !== 'uncategorized' && categoryNamesById[note.categoryId] && (
                        <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                          {categoryNamesById[note.categoryId]}
                        </span>
                      )}
                    </div>
                    {isNoteLocked ? (
                      <div className="flex items-center gap-2 text-muted-foreground/50">
                        <Lock className="h-4 w-4 flex-shrink-0" />
                        <span className="text-sm italic">Locked</span>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground truncate printable-note-content">
                        {truncatedDescription || 'No content'}
                      </p>
                    )}
                  </div>
                  
                  {/* Action Menu */}
                  <div className="flex-shrink-0 no-print">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                        <Button variant="ghost" size="icon" className="h-8 w-8">
                          <MoreVertical className="h-4 w-4" />
                          <span className="sr-only">Note options</span>
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => openEditDialog(note)} disabled={isNoteLocked}>
                          <Edit className="mr-2 h-4 w-4" />
                          <span>Edit</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => handlePrintNote(note.id)} disabled={isNoteLocked}>
                          <Printer className="mr-2 h-4 w-4" />
                          <span>Print</span>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onSelect={() => {
                          if (isNoteLocked) {
                            handleUnlockRequest(note, 'view');
                          } else {
                            toggleLock(note);
                          }
                        }}>
                          {isNoteLocked ? (
                            <UnlockIcon className="mr-2 h-4 w-4" />
                          ) : (
                            <Lock className="mr-2 h-4 w-4" />
                          )}
                          <span>{isNoteLocked ? 'Unlock Note' : 'Lock Note'}</span>
                        </DropdownMenuItem>
                        {isNoteLocked && (
                          <DropdownMenuItem onSelect={() => handleUnlockRequest(note, 'remove_lock')}>
                            <UnlockIcon className="mr-2 h-4 w-4" />
                            <span>Remove Lock</span>
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem 
                          className="text-destructive focus:text-destructive" 
                          onSelect={() => setDeletingNote(note)}
                        >
                          <Trash2 className="mr-2 h-4 w-4" />
                          <span>Delete</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      ) : (
        <div className="text-center py-16 text-muted-foreground border-2 border-dashed rounded-lg bg-card/60 no-print">
          <NotesIcon className="mx-auto h-12 w-12 mb-4" />
          <h3 className="text-xl font-semibold">No notes found</h3>
          <p>{searchTerm ? 'Try adjusting your search term.' : 'Click the "Create Note" button to get started.'}</p>
        </div>
      )}

      {editingNote && (
        <Dialog open={isFormDialogOpen} onOpenChange={setIsFormDialogOpen}>
          <DialogContent className="w-screen h-screen max-w-none max-h-none m-0 p-0 rounded-none">
            {/* Header Bar */}
            <div className="sticky top-0 bg-background border-b px-6 py-4 flex items-center justify-between z-10">
              <div className="flex-1">
                <DialogTitle className="text-2xl font-bold">Edit Note</DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Update the details of your note
                </DialogDescription>
              </div>
              <div className="flex items-center gap-2">
                <Button 
                  type="submit" 
                  disabled={isSubmitting}
                  onClick={form.handleSubmit(handleFormSubmit)}
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9"
                >
                  {isSubmitting ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-check"><path d="M20 6 9 17l-5-5"/></svg>
                  )}
                  <span className="sr-only">Save</span>
                </Button>
                <Button 
                  type="button" 
                  variant="ghost" 
                  size="icon"
                  onClick={() => setIsFormDialogOpen(false)}
                  className="h-9 w-9"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-x"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                  <span className="sr-only">Cancel</span>
                </Button>
              </div>
            </div>
            
            {/* Content Area */}
            <div className="overflow-y-auto h-[calc(100vh-80px)] px-8 md:px-16 lg:px-32 py-8">
              <Form {...form}>
                <form onSubmit={form.handleSubmit(handleFormSubmit)} className="space-y-6">
                  <FormField
                    control={form.control}
                    name="title"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-lg font-semibold">Title</FormLabel>
                        <FormControl>
                          <Input placeholder="Note title" {...field} className="text-lg py-6" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="categoryId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-lg font-semibold">Category</FormLabel>
                        <Select onValueChange={handleEditCategorySelect} value={field.value}>
                          <FormControl>
                            <SelectTrigger className="w-full sm:w-[260px]">
                              <SelectValue placeholder="Select category" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="uncategorized">Uncategorized</SelectItem>
                            {categories.length > 0 && <SelectSeparator />}
                            {categories.map((cat) => (
                              <SelectItem key={cat.id} value={cat.id} className="group/item">
                                <div className="flex justify-between items-center w-full gap-2">
                                  <span>{cat.name}</span>
                                  <NoteCategoryActionMenu
                                    category={cat}
                                    triggerClass="opacity-0 group-hover/item:opacity-100"
                                  />
                                </div>
                              </SelectItem>
                            ))}
                            <SelectSeparator />
                            <SelectItem value={CREATE_NEW_CATEGORY_VALUE}>
                              <div className="flex items-center text-primary">
                                <Plus className="mr-2 h-4 w-4" />
                                Add Category
                              </div>
                            </SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="description"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-lg font-semibold">Content</FormLabel>
                        <FormControl>
                          <div className="min-h-[400px] rounded-lg bg-background/60">
                            <QuillEditor
                              value={field.value || ''}
                              onChange={field.onChange}
                              placeholder="Type your note here..."
                            />
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </form>
              </Form>
            </div>
          </DialogContent>
        </Dialog>
      )}
      
      {deletingNote && (
         <AlertDialog open={!!deletingNote} onOpenChange={(isOpen) => !isOpen && setDeletingNote(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
              <AlertDialogDescription>
                This action cannot be undone. This will permanently delete the note titled "{deletingNote.title}".
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={() => setDeletingNote(null)}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={confirmDeleteNote}
                className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}

      {unlockingNote && currentUser && (
        <UnlockDialog
          isOpen={!!unlockingNote}
          onOpenChange={() => setUnlockingNote(null)}
          noteTitle={unlockingNote.title}
          userId={currentUser.id}
          onPinVerified={() => handlePinSuccess(unlockingNote.id)}
        />
      )}

      {viewingNote && (
        <Dialog open={!!viewingNote} onOpenChange={(isOpen) => !isOpen && setViewingNote(null)}>
          <DialogContent className="w-screen h-screen max-w-none max-h-none m-0 p-0 rounded-none">
            {/* Header Bar */}
            <div className="sticky top-0 bg-background border-b px-6 py-4 relative z-10">
              <div className="pr-24">
                <DialogTitle className="text-2xl font-bold mb-1">{viewingNote.title}</DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Last updated: {format(new Date(viewingNote.updatedAt), "MMMM d, yyyy 'at' h:mm a")}
                </DialogDescription>
              </div>
            </div>
            
            {/* Content Area */}
            <div className="overflow-y-auto h-[calc(100vh-80px)] px-8 md:px-16 lg:px-32 py-8 relative">
              <div className="ql-snow">
                <div
                  className="ql-editor note-reader-content prose prose-lg max-w-none dark:prose-invert prose-headings:font-bold prose-p:leading-relaxed prose-p:mb-4 prose-headings:mb-3 prose-headings:mt-6"
                  onClick={(e) => {
                    const target = e.target as HTMLElement;
                    if (target.closest('a')) return;
                    const listItem = target.closest('li[data-list="checked"], li[data-list="unchecked"]') as HTMLLIElement | null;
                    if (!listItem || !viewingNote) return;

                    const isChecked = listItem.getAttribute('data-list') === 'checked';
                    listItem.setAttribute('data-list', isChecked ? 'unchecked' : 'checked');
                    const updatedHtml = e.currentTarget.innerHTML;
                    setViewingNote({ ...viewingNote, description: updatedHtml });
                    updateNote({ id: viewingNote.id, updates: { description: updatedHtml } });
                  }}
                  dangerouslySetInnerHTML={{ __html: viewingNote.description || '<p class="text-muted-foreground italic">No content</p>' }}
                />
              </div>

              <style jsx global>{`
                .note-reader-content {
                  padding: 0 !important;
                  height: auto !important;
                  overflow-wrap: break-word;
                  word-break: break-word;
                }
                .note-reader-content li[data-list="checked"],
                .note-reader-content li[data-list="unchecked"] {
                  cursor: pointer;
                }
                .note-reader-content li[data-list="checked"] > .ql-ui,
                .note-reader-content li[data-list="unchecked"] > .ql-ui {
                  cursor: pointer;
                  color: hsl(var(--primary));
                }
                .note-reader-content li[data-list="checked"] {
                  text-decoration: line-through;
                  opacity: 0.65;
                }
                .note-reader-content img {
                  width: 100%;
                  max-width: 100%;
                  height: 320px;
                  object-fit: contain;
                  background: hsl(var(--muted) / 0.35);
                  border-radius: 0.5rem;
                  margin: 0.75rem 0;
                  display: block;
                }
                .note-reader-content iframe,
                .note-reader-content video {
                  width: 100%;
                  max-width: 100%;
                  height: 340px;
                  border-radius: 0.5rem;
                  margin: 0.75rem 0;
                  display: block;
                }
                .note-reader-content a {
                  color: hsl(var(--primary));
                  text-decoration: underline;
                }
                .note-reader-content blockquote {
                  border-left: 4px solid hsl(var(--primary));
                  padding-left: 14px;
                  margin: 10px 0;
                  color: hsl(var(--muted-foreground));
                  font-style: italic;
                }
              `}</style>
              
              {/* Fixed Action Buttons */}
              <div className="fixed bottom-6 right-6 flex flex-col gap-2">
                <Button 
                  variant="default" 
                  size="icon"
                  onClick={() => {
                    setViewingNote(null);
                    openEditDialog(viewingNote);
                  }}
                  className="h-12 w-12 rounded-full shadow-lg"
                >
                  <Edit className="h-6 w-6" />
                  <span className="sr-only">Edit</span>
                </Button>
                <Button 
                  variant="secondary" 
                  size="icon"
                  onClick={() => setViewingNote(null)}
                  className="h-12 w-12 rounded-full shadow-lg"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-x"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                  <span className="sr-only">Close</span>
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
      <NoteCategoryModal
        isOpen={isCategoryModalOpen}
        onOpenChange={setIsCategoryModalOpen}
      />
    </div>
  );
}