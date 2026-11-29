'use client';

import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useCreateNoteCategory, useUpdateNoteCategory } from '@/hooks/use-notes';
import { useToast } from '@/hooks/use-toast';
import type { NoteCategory } from '@/types';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { getCurrentUser } from '@/lib/client-auth';

const noteCategoryFormSchema = z.object({
  name: z.string().min(2, 'Category name must be at least 2 characters.'),
});

type NoteCategoryFormValues = z.infer<typeof noteCategoryFormSchema>;

interface NoteCategoryModalProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  categoryToEdit?: NoteCategory;
}

export function NoteCategoryModal({ isOpen, onOpenChange, categoryToEdit }: NoteCategoryModalProps) {
  const { toast } = useToast();
  const currentUser = getCurrentUser();
  const { mutate: createCategory } = useCreateNoteCategory(currentUser?.id);
  const { mutate: updateCategory } = useUpdateNoteCategory(currentUser?.id);

  const isEditing = !!categoryToEdit;

  const form = useForm<NoteCategoryFormValues>({
    resolver: zodResolver(noteCategoryFormSchema),
    defaultValues: { name: '' },
  });

  useEffect(() => {
    if (isOpen) {
      if (isEditing) {
        form.setValue('name', categoryToEdit.name);
      } else {
        form.reset({ name: '' });
      }
    }
  }, [isOpen, isEditing, categoryToEdit, form]);

  const onSubmit = (data: NoteCategoryFormValues) => {
    if (!currentUser) {
      toast({ variant: 'destructive', title: 'Not authenticated' });
      return;
    }
    if (isEditing) {
      updateCategory(
        { id: categoryToEdit.id, name: data.name },
        {
          onError: (err) => toast({ variant: 'destructive', title: 'Error', description: err.message }),
        }
      );
      toast({ variant: 'success', title: 'Category Updated' });
      onOpenChange(false);
    } else {
      createCategory(
        { name: data.name },
        {
          onError: (err) => toast({ variant: 'destructive', title: 'Error', description: err.message }),
        }
      );
      toast({ variant: 'success', title: 'Category Created' });
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Edit Note Category' : 'Add Note Category'}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? `Enter a new name for "${categoryToEdit.name}".`
              : 'What should the new note category be called?'}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Category Name</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g., Meeting Notes" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit">{isEditing ? 'Save Changes' : 'Create Category'}</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
