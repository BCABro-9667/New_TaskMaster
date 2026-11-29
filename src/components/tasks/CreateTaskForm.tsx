
'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormMessage,
} from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import type { Assignee } from '@/types';
import { useState, useCallback, useEffect } from 'react';
import { CalendarIcon, User, ArrowUp, StickyNote } from 'lucide-react';
import { taskFormSchema, type TaskFormValues } from './TaskFormSchema';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SelectSeparator
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { format, parseISO } from 'date-fns';
import { CreateAssigneeDialog } from '@/components/assignees/CreateAssigneeDialog';
import { useAssignees, useCreateTask } from '@/hooks/use-tasks';
import { Textarea } from '../ui/textarea';
import { UserPlus } from 'lucide-react';

const CREATE_NEW_ASSIGNEE_VALUE = "__CREATE_NEW_ASSIGNEE__";
const EMPTY_ASSIGNEES: Assignee[] = [];

interface CreateTaskFormProps {
  currentUserId: string | null; 
  lastSelectedAssigneeId: string;
  onAssigneeChange: (assigneeId: string) => void;
}

export function CreateTaskForm({ currentUserId, lastSelectedAssigneeId, onAssigneeChange }: CreateTaskFormProps) {
  const { toast } = useToast();
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [isCreateAssigneeDialogOpen, setIsCreateAssigneeDialogOpen] = useState(false);
  const [isNoteDialogOpen, setIsNoteDialogOpen] = useState(false);
  const [noteContent, setNoteContent] = useState('');
  const [draftNote, setDraftNote] = useState('');

  const { data: assigneesData, refetch: refetchAssignees } = useAssignees(currentUserId);
  const assigneesForDropdown = assigneesData ?? EMPTY_ASSIGNEES;
  const { mutate: createTask } = useCreateTask(currentUserId);

  const form = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: {
      title: '',
      assignedTo: 'unassigned', 
      deadline: format(new Date(), 'yyyy-MM-dd'),
    },
  });

  useEffect(() => {
    const nextAssignee =
      lastSelectedAssigneeId ||
      (assigneesForDropdown.length > 0 ? assigneesForDropdown[0].id : undefined);
    if (nextAssignee && form.getValues('assignedTo') !== nextAssignee) {
      form.setValue('assignedTo', nextAssignee);
    }
  }, [lastSelectedAssigneeId, assigneesForDropdown, form]);


  const handleAssigneeCreated = (newAssignee: Assignee) => {
    refetchAssignees().then(() => {
      onAssigneeChange(newAssignee.id);
      form.setValue('assignedTo', newAssignee.id, { shouldValidate: true });
    });
    setIsCreateAssigneeDialogOpen(false);
  };
  
  const onSubmit = useCallback((values: TaskFormValues) => {
    if (!currentUserId) {
      toast({ variant: 'destructive', title: 'Error', description: 'User not identified. Cannot create task.' });
      return;
    }
    if (!values.title.trim()) {
        form.setError('title', { type: 'manual', message: 'Task description cannot be empty.' });
        return;
    }
    
    const taskDataForApi = {
      title: values.title,
      description: noteContent.trim(), 
      assignedTo: values.assignedTo === 'unassigned' ? undefined : values.assignedTo,
      deadline: values.deadline,
      status: 'todo' as const, 
    };

    createTask(taskDataForApi, {
      onError: (error) => {
        toast({
          variant: 'destructive',
          title: 'Failed to Create Task',
          description: error.message || 'An unexpected error occurred.',
        });
      },
    });

    setNoteContent('');
    setDraftNote('');
    form.reset({
      title: '',
      assignedTo: values.assignedTo, // Keep the last selected assignee
      deadline: format(new Date(), 'yyyy-MM-dd'),
    });
  }, [createTask, currentUserId, toast, form, noteContent]);


  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      form.handleSubmit(onSubmit)();
    }
  };


  return (
    <>
      <Form {...form}>
        <form 
          onSubmit={form.handleSubmit(onSubmit)} 
          className="relative flex flex-col justify-between w-full p-2.5 sm:p-3 sm:pr-4 rounded-2xl border bg-background shadow-lg focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 transition-all"
        >
          <FormField
            control={form.control}
            name="title"
            render={({ field }) => (
              <FormItem>
                <FormControl>
                    <Textarea 
                        placeholder="Write Your Task ...." 
                        {...field} 
                        onKeyDown={handleKeyDown}
                        className="w-full border-none bg-transparent shadow-none focus:ring-0 focus:outline-none focus-visible:ring-0 focus-visible:ring-offset-0 resize-none min-h-[40px] text-base"
                    />
                </FormControl>
                <FormMessage className="pl-2 pb-1"/>
              </FormItem>
            )}
          />

          <div className="flex flex-nowrap justify-between items-center gap-1 sm:gap-2 pt-1 w-full">
             <div className="flex flex-nowrap items-center gap-0.5 sm:gap-1 min-w-0 flex-1">
                <FormField
                    control={form.control}
                    name="assignedTo"
                    render={({ field }) => (
                    <FormItem className="min-w-0 shrink">
                        <Select 
                            onValueChange={(value) => {
                                if (value === CREATE_NEW_ASSIGNEE_VALUE) {
                                setIsCreateAssigneeDialogOpen(true);
                                } else {
                                field.onChange(value);
                                onAssigneeChange(value);
                                }
                            }} 
                            value={field.value}
                            disabled={!currentUserId}
                        >
                        <FormControl>
                            <SelectTrigger className="h-9 border-none bg-transparent hover:bg-muted text-muted-foreground focus:ring-0 focus:ring-offset-0 gap-1 px-1.5 sm:pl-2 sm:pr-1 max-w-full">
                                <SelectValue>
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <User className="h-4 w-4 shrink-0" />
                                    <span className="text-xs sm:text-sm font-medium truncate max-w-[110px] sm:max-w-[200px]">
                                      {assigneesForDropdown.find(a => a.id === field.value)?.name || 'Unassigned'}
                                    </span>
                                  </div>
                                </SelectValue>
                            </SelectTrigger>
                        </FormControl>
                        <SelectContent align='end'>
                            <SelectItem value="unassigned">Unassigned</SelectItem>
                            <SelectSeparator />
                            {assigneesForDropdown.map((assignee) => (
                            <SelectItem key={assignee.id} value={assignee.id}>
                                {assignee.name}
                            </SelectItem>
                            ))}
                            <SelectSeparator />
                            <SelectItem value={CREATE_NEW_ASSIGNEE_VALUE} className="text-primary">
                            <div className="flex items-center">
                                <UserPlus className="mr-2 h-4 w-4" />
                                Create New Assignee...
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
                    name="deadline"
                    render={({ field }) => (
                    <FormItem className="shrink-0">
                        <Popover open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
                            <PopoverTrigger asChild>
                            <FormControl>
                                <Button
                                variant="ghost"
                                className={cn("h-9 w-auto text-muted-foreground font-normal gap-1 sm:gap-2 px-1.5 sm:px-2 text-xs sm:text-sm whitespace-nowrap", !field.value && "text-muted-foreground")}
                                >
                                <CalendarIcon className="h-4 w-4 shrink-0" />
                                {field.value ? format(parseISO(field.value), 'MMM d') : <span>Pick date</span>}
                                </Button>
                            </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="end">
                            <Calendar
                                mode="single"
                                selected={field.value ? parseISO(field.value) : undefined}
                                onSelect={(date) => {
                                    field.onChange(date ? format(date, 'yyyy-MM-dd') : '');
                                    setIsCalendarOpen(false);
                                }}
                                disabled={(date) => date < new Date(new Date().setDate(new Date().getDate() -1))}
                                initialFocus
                            />
                            </PopoverContent>
                        </Popover>
                        <FormMessage />
                    </FormItem>
                    )}
                />
                <Button
                  type="button"
                  variant="ghost"
                  className={cn(
                    "relative h-9 w-9 sm:w-auto font-normal gap-1.5 px-0 sm:px-2 shrink-0",
                    noteContent ? "text-primary font-medium" : "text-muted-foreground"
                  )}
                  onClick={() => {
                    setDraftNote(noteContent);
                    setIsNoteDialogOpen(true);
                  }}
                  title={noteContent ? 'Edit Note' : 'Add Note'}
                  aria-label={noteContent ? 'Edit Note' : 'Add Note'}
                >
                  <StickyNote className="h-4 w-4 shrink-0" />
                  <span className="hidden sm:inline text-sm">{noteContent ? 'Note Added' : 'Add Note'}</span>
                  {noteContent && (
                    <span className="sm:hidden absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-primary" />
                  )}
                </Button>
             </div>
            
            <Button 
                type="submit" 
                size="icon" 
                aria-label="Create task"
                className="h-9 w-9 rounded-full shrink-0" 
                disabled={!currentUserId}
            >
                <ArrowUp className="h-5 w-5" />
            </Button>
          </div>
        </form>
      </Form>
      <Dialog open={isNoteDialogOpen} onOpenChange={setIsNoteDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>{noteContent ? 'Edit Note' : 'Add Note'} for Task</DialogTitle>
            <DialogDescription>
              {noteContent ? 'Update the note for this task.' : 'Add a detailed note or description for this task.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="create-task-note">Note / Description</Label>
              <Textarea
                id="create-task-note"
                placeholder="Add your note here..."
                className="resize-none min-h-[120px]"
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
                maxLength={500}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setIsNoteDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => {
                  setNoteContent(draftNote);
                  setIsNoteDialogOpen(false);
                }}
              >
                Save Note
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      {currentUserId && ( 
        <CreateAssigneeDialog 
          isOpen={isCreateAssigneeDialogOpen}
          onOpenChange={setIsCreateAssigneeDialogOpen}
          onAssigneeCreated={handleAssigneeCreated}
          currentUserId={currentUserId}
        />
      )}
    </>
  );
}
