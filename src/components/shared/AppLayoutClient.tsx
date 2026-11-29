'use client';

import type { User } from '@/types';
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getTasks, getAssignees } from '@/lib/tasks';
import { getNotes, getNoteCategories } from '@/lib/notes';
import { getUrls, getUrlCategories } from '@/lib/url-storage';
import { getCache, setCache } from '@/lib/cache-utils';
import { mergeBackgroundWithPending } from '@/lib/workspace-helpers';
import { Navbar } from './Navbar';

interface AppLayoutClientProps {
    user: User;
    children: React.ReactNode;
}

export function AppLayoutClient({ user, children }: AppLayoutClientProps) {
    const queryClient = useQueryClient();

    useEffect(() => {
        if (!user?.id) return;
        const userId = user.id;

        const warmWorkspaceCache = async () => {
            try {
                if (!getCache(`tasks_${userId}`)) {
                    const tasks = await getTasks(userId);
                    const merged = mergeBackgroundWithPending(tasks, queryClient.getQueryData(['tasks', userId, 'list']));
                    setCache(`tasks_${userId}`, merged);
                    queryClient.setQueryData(['tasks', userId, 'list'], merged);
                }
                if (!getCache(`assignees_${userId}`)) {
                    const assignees = await getAssignees(userId);
                    const merged = mergeBackgroundWithPending(assignees, queryClient.getQueryData(['assignees', userId, 'list']));
                    setCache(`assignees_${userId}`, merged);
                    queryClient.setQueryData(['assignees', userId, 'list'], merged);
                }
                if (!getCache(`notes_${userId}`)) {
                    const notes = await getNotes(userId);
                    const merged = mergeBackgroundWithPending(notes, queryClient.getQueryData(['notes', userId, 'list']));
                    setCache(`notes_${userId}`, merged);
                    queryClient.setQueryData(['notes', userId, 'list'], merged);
                }
                if (!getCache(`note_categories_${userId}`)) {
                    const noteCategories = await getNoteCategories(userId);
                    const merged = mergeBackgroundWithPending(noteCategories, queryClient.getQueryData(['notes', userId, 'categories']));
                    setCache(`note_categories_${userId}`, merged);
                    queryClient.setQueryData(['notes', userId, 'categories'], merged);
                }
                if (!getCache(`urls_${userId}`)) {
                    const urls = await getUrls(userId);
                    const merged = mergeBackgroundWithPending(urls, queryClient.getQueryData(['urlStorage', userId, 'urls']));
                    setCache(`urls_${userId}`, merged);
                    queryClient.setQueryData(['urlStorage', userId, 'urls'], merged);
                }
                if (!getCache(`url_categories_${userId}`)) {
                    const cats = await getUrlCategories(userId);
                    const merged = mergeBackgroundWithPending(cats, queryClient.getQueryData(['urlStorage', userId, 'categories']));
                    setCache(`url_categories_${userId}`, merged);
                    queryClient.setQueryData(['urlStorage', userId, 'categories'], merged);
                }
            } catch (error) {
                console.warn('Workspace background cache warmup failed:', error);
            }
        };

        warmWorkspaceCache();
    }, [user?.id, queryClient]);

    const backgroundStyle = user?.backgroundImageUrl
    ? { backgroundImage: `url(${user.backgroundImageUrl})` }
    : {};

    return (
        <div 
            className="flex flex-col min-h-screen bg-background bg-cover bg-center bg-no-repeat bg-fixed main-bg-container" 
            style={backgroundStyle}
        >
            <div className="flex flex-col min-h-screen bg-background/60 backdrop-blur-sm app-layout-main-container">
                <Navbar />
                <main className="flex-grow w-full px-[5%] py-8">
                  {children}
                </main>
                <footer className="py-4 text-center text-sm text-muted-foreground border-t border-border footer-component bg-background/50 hidden sm:block">
                  © {new Date().getFullYear()} TaskMaster. All rights reserved.
                </footer>
            </div>
        </div>
    )
}