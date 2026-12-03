
'use client';

import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useToast } from '@/hooks/use-toast';
import { useCreateNote, useNoteCategories } from '@/hooks/use-notes';
import { getCurrentUser, restorePersistedUser } from '@/lib/client-auth';
import type { User } from '@/types';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { QuillEditor } from '@/components/notes/QuillEditor';
import { NoteCategoryModal } from '@/components/notes/NoteCategoryModal';
import { NoteCategoryActionMenu } from '@/components/notes/NoteCategoryActionMenu';
import { Loader2, ArrowLeft, Save, Plus, Folder } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

const noteFormSchema = z.object({
  title: z.string().min(1, 'Title is required').max(100, 'Title is too long'),
  description: z.string().optional(),
  categoryId: z.string(),
});

type NoteFormValues = z.infer<typeof noteFormSchema>;

const LOCAL_STORAGE_KEY = 'newNoteDraft';
const CREATE_NEW_CATEGORY_VALUE = '__CREATE_NEW_NOTE_CAT__';

export default function NewNotePage() {
  const router = useRouter();
  const { toast } = useToast();
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const ensureUser = async () => {
      const user = getCurrentUser() || (await restorePersistedUser());
      if (!isMounted) return;
      if (!user) {
        router.replace('/login');
      } else {
        setCurrentUser(user);
      }
    };
    void ensureUser();
    return () => {
      isMounted = false;
    };
  }, [router]);

  const { mutate: createNote } = useCreateNote(currentUser?.id);
  const { data: categories = [] } = useNoteCategories(currentUser?.id);

  const form = useForm<NoteFormValues>({
    resolver: zodResolver(noteFormSchema),
    defaultValues: {
      title: '',
      description: '',
      categoryId: 'uncategorized',
    },
  });

  // Load from localStorage on mount
  useEffect(() => {
    const savedDraft = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (savedDraft) {
      try {
        const parsedDraft = JSON.parse(savedDraft);
        form.reset({
          title: parsedDraft.title || '',
          description: parsedDraft.description || '',
          categoryId: parsedDraft.categoryId || 'uncategorized',
        });
      } catch (e) {
        console.error("Failed to parse note draft from localStorage", e);
        localStorage.removeItem(LOCAL_STORAGE_KEY);
      }
    }
  }, [form]);

  // Save to localStorage on change
  useEffect(() => {
    const subscription = form.watch((value) => {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(value));
    });
    return () => subscription.unsubscribe();
  }, [form]);

  const handleCategorySelect = (value: string) => {
    if (value === CREATE_NEW_CATEGORY_VALUE) {
      setIsCategoryModalOpen(true);
    } else {
      form.setValue('categoryId', value);
    }
  };

  const handleFormSubmit: SubmitHandler<NoteFormValues> = (data) => {
    createNote(
      {
        title: data.title,
        description: data.description || '',
        categoryId: data.categoryId || 'uncategorized',
      },
      {
        onError: (error) => {
          toast({
            variant: 'destructive',
            title: 'Error creating note',
            description: error.message,
          });
        },
      }
    );
    localStorage.removeItem(LOCAL_STORAGE_KEY);
    form.reset({ title: '', description: '', categoryId: 'uncategorized' });
    router.push('/notes');
  };

  if (!currentUser) {
    return (
      <div className="flex justify-center items-center min-h-[calc(100vh-200px)]">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }
  
  return (
    <TooltipProvider>
    <div className="max-w-4xl mx-auto flex flex-col min-h-[calc(100vh-8rem)]">
      <Form {...form}>
        <form onSubmit={form.handleSubmit(handleFormSubmit)} className="flex flex-col flex-grow">
          <div className="sticky top-[65px] z-10 bg-background/80 backdrop-blur-sm pt-4 pb-3">
              <div className="flex items-start gap-4 mb-2">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" asChild>
                      <Link href="/notes">
                        <ArrowLeft />
                        <span className="sr-only">Back to Notes</span>
                      </Link>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>Back to Notes</p>
                  </TooltipContent>
                </Tooltip>
                <FormField
                  control={form.control}
                  name="title"
                  render={({ field }) => (
                    <FormItem className="w-full">
                      <FormLabel className="sr-only">Title</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="Title"
                          {...field}
                          className="text-4xl font-bold border-0 bg-transparent shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 px-2 h-auto outline-none focus:outline-none"
                        />
                      </FormControl>
                      <FormMessage className="px-2" />
                    </FormItem>
                  )}
                />
              </div>
              <div className="flex items-center gap-2 pl-12">
                <FormField
                  control={form.control}
                  name="categoryId"
                  render={({ field }) => (
                    <FormItem>
                      <Select onValueChange={handleCategorySelect} value={field.value}>
                        <FormControl>
                          <SelectTrigger className="h-8 w-auto min-w-[150px] rounded-full text-xs">
                            <div className="flex items-center gap-1.5">
                              <Folder className="h-3.5 w-3.5 text-muted-foreground" />
                              <SelectValue placeholder="Category" />
                            </div>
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
                    </FormItem>
                  )}
                />
              </div>
          </div>
          
          <div className="flex-grow flex flex-col min-h-[360px] mb-4 mt-2 rounded-lg bg-background/60">
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem className="flex-grow flex flex-col">
                  <FormLabel className="sr-only">Note Content</FormLabel>
                  <FormControl>
                    <QuillEditor
                      value={field.value || ''}
                      onChange={field.onChange}
                      placeholder="Type your note here..."
                      className="flex-grow"
                    />
                  </FormControl>
                  <FormMessage className="px-2" />
                </FormItem>
              )}
            />
          </div>

          <div className="sticky bottom-6 mt-auto py-4 bg-background/80 backdrop-blur-sm">
            <Button type="submit" size="lg" className="w-full">
              <Save className="mr-2 h-5 w-5" />
              Create Note
            </Button>
          </div>
        </form>
      </Form>
      <NoteCategoryModal
        isOpen={isCategoryModalOpen}
        onOpenChange={setIsCategoryModalOpen}
      />
    </div>
    </TooltipProvider>
  );
}
