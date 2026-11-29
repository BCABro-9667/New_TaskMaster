'use client';

import { useDeleteNoteCategory } from '@/hooks/use-notes';
import { useToast } from '@/hooks/use-toast';
import type { NoteCategory } from '@/types';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { getCurrentUser } from '@/lib/client-auth';

interface DeleteNoteCategoryAlertProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  category: NoteCategory;
}

export function DeleteNoteCategoryAlert({ isOpen, onOpenChange, category }: DeleteNoteCategoryAlertProps) {
  const { toast } = useToast();
  const currentUser = getCurrentUser();
  const { mutate: deleteCategory } = useDeleteNoteCategory(currentUser?.id);

  const handleDelete = () => {
    deleteCategory(category.id, {
      onError: (err) => toast({ variant: 'destructive', title: 'Error', description: err.message }),
    });
    toast({ title: 'Category Deleted' });
    onOpenChange(false);
  };

  return (
    <AlertDialog open={isOpen} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
          <AlertDialogDescription>
            This will permanently delete the "{category.name}" category. Notes within this category will become uncategorized. This action cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90">
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
