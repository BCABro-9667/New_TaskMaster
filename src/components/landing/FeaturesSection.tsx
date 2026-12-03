
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ListChecks, Link2, StickyNote, BarChart3, CheckCircle2 } from 'lucide-react';
import Image from 'next/image';
import img1 from './11.png';
import img2 from './2.png';
import img3 from './3.png';
import img4 from './4.png';

const corePillars = [
  {
    icon: <ListChecks className="h-7 w-7 text-primary" />,
    title: 'Task Management',
    subtitle: 'Plan, Pin & Deliver on Time',
    description:
      'Create todos in seconds with custom deadlines, instant notes attached during creation, priority pinning, and real-time assignee delegation.',
    highlights: [
      'Pin top-priority tasks with highlighted outlines',
      'Attach notes right from the Quick Add bar',
      'Track pending, overdue, and completed statuses',
    ],
  },
  {
    icon: <Link2 className="h-7 w-7 text-primary" />,
    title: 'URL Storage',
    subtitle: 'Save, Categorize & Shorten Links',
    description:
      'Keep every important resource, article, and project reference organized under custom category tabs with one-click AI URL shortening.',
    highlights: [
      'Organize bookmarks into custom category tabs',
      'Copy, preview, and open saved links anytime',
      'Built-in smart link shortener for clean sharing',
    ],
  },
  {
    icon: <StickyNote className="h-7 w-7 text-primary" />,
    title: 'Rich Notes',
    subtitle: 'Write, Check Off & Lock Privately',
    description:
      'Draft flexible, auto-expanding rich text notes with interactive checklists that strike through as you complete items, embedded media, and PIN security.',
    highlights: [
      'Interactive checkboxes in both edit and read modes',
      'Auto-detected links plus image & video embeds',
      'Optional 4-digit PIN lock for private notes',
    ],
  },
];

const features = [
  {
    icon: <ListChecks className="h-8 w-8 text-primary" />,
    title: 'Comprehensive Task Management',
    description: 'Create, pin, assign, and track tasks with deadlines, statuses, and inline notes. Keep every deliverable organized in one place.',
    image: img1,
    imageAlt: 'Task list interface showing tasks and assignees.',
    imageHint: 'task list'
  },
  {
    icon: <Link2 className="h-8 w-8 text-primary" />,
    title: 'Smart URL Storage & Shortener',
    description: 'Store project links under custom categories, search bookmarks effortlessly, and shorten long URLs in one click.',
    image: img2,
    imageAlt: 'Organized workspace links and assignee overview.',
    imageHint: 'url storage'
  },
  {
    icon: <StickyNote className="h-8 w-8 text-primary" />,
    title: 'Interactive Rich Notes',
    description: 'Write flexible notes with formatting, automatic link detection, embedded images or videos, and live checklists with strikethrough.',
    image: img3,
    imageAlt: 'Rich text notes and AI-assisted productivity workflow.',
    imageHint: 'rich notes'
  },
  {
    icon: <BarChart3 className="h-8 w-8 text-primary" />,
    title: 'Assignee & Progress Tracking',
    description: 'Manage team members, delegate tasks with profile visibility, and visualize task progress with intuitive charts and AI deadline suggestions.',
    image: img4,
    imageAlt: 'Dashboard showing a bar chart of task progress.',
    imageHint: 'dashboard chart'
  },
];

export function FeaturesSection() {
  return (
    <section id="features" className="w-full py-12 md:py-24 lg:py-32 bg-muted/50">
      <div className="w-full px-[5%]">
        <div className="flex flex-col items-center justify-center space-y-4 text-center mb-12">
          <div className="inline-block rounded-lg bg-primary/10 px-3 py-1 text-sm text-primary font-medium">
            Core Workspace Pillars
          </div>
          <h2 className="text-3xl font-bold tracking-tighter sm:text-4xl md:text-5xl font-headline">
            Tasks, URLs & Notes — Built Together
          </h2>
          <p className="mx-auto max-w-[720px] text-muted-foreground md:text-xl/relaxed lg:text-base/relaxed xl:text-xl/relaxed">
            TaskMaster brings together task management, organized URL storage, and rich interactive notes in one seamless workspace.
          </p>
        </div>

        {/* Highlighted 3-Pillar Cards: Task Management, URL Storage, Notes */}
        <div className="grid gap-6 md:grid-cols-3 mb-20">
          {corePillars.map((pillar) => (
            <Card key={pillar.title} className="group border-primary/15 shadow-md hover:-translate-y-1 hover:shadow-xl hover:border-primary/40 transition-all duration-200 ease-out bg-card flex flex-col">
              <CardHeader>
                <div className="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 transition-transform duration-200 group-hover:scale-110">
                  {pillar.icon}
                </div>
                <CardTitle className="text-2xl font-headline">{pillar.title}</CardTitle>
                <CardDescription className="font-medium text-primary/80">
                  {pillar.subtitle}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 flex-1 flex flex-col justify-between">
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {pillar.description}
                </p>
                <ul className="space-y-2 pt-2 border-t border-border/60">
                  {pillar.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-xs sm:text-sm text-foreground/90">
                      <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="grid gap-12 md:gap-16">
          {features.map((feature, index) => (
            <div
              key={feature.title}
              className={`group grid items-center gap-8 lg:grid-cols-2 lg:gap-12 ${
                index % 2 !== 0 ? 'lg:grid-flow-row-dense' : ''
              }`}
            >
              <div className={`space-y-4 ${index % 2 !== 0 ? 'lg:col-start-2' : ''}`}>
                <div className="inline-block rounded-lg bg-primary/10 p-3 transition-transform duration-200 group-hover:scale-110">
                  {feature.icon}
                </div>
                <h3 className="text-2xl font-bold font-headline">{feature.title}</h3>
                <p className="text-muted-foreground">{feature.description}</p>
              </div>
              <Image
                src={feature.image}
                alt={feature.imageAlt}
                width={550}
                height={310}
                className="mx-auto aspect-video overflow-hidden rounded-xl object-cover object-center sm:w-full transition-transform duration-300 ease-out group-hover:scale-[1.02]"
                data-ai-hint={feature.imageHint}
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
