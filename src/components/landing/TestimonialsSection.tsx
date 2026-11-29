
'use client';
import * as React from "react";
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Star } from 'lucide-react';
import Autoplay from "embla-carousel-autoplay";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from "@/components/ui/carousel";
import { cn } from "@/lib/utils";

const testimonials = [
  {
    name: 'Abhisekh P.',
    role: 'Project Manager',
    avatar: 'https://res.cloudinary.com/dbq6x3z0x/image/upload/v1758521979/Gemini_Generated_Image_hyuar4hyuar4hyua_szwynt.png',
    avatarFallback: 'AP',
    avatarHint: 'profile photo',
    stars: 5,
    text: "TaskMaster has revolutionized how our team handles projects. The AI deadline suggestions are a game-changer!",
  },
  {
    name: 'Avdhesh Kumar.',
    role: 'Web Developer',
    avatar: 'https://lh3.googleusercontent.com/a/ACg8ocIXTHLnX72af3qMkMNrsrTyKrPcAGhqZmFtxFy9GwE_d-px0lGK=s360-c-no',
    avatarFallback: 'AK',
    avatarHint: 'profile photo',
    stars: 5,
    text: "As a freelancer, staying organized is key. TaskMaster's intuitive interface and progress tracking help me stay on top of all my client work.",
  },
  {
    name: 'Ayush Saini.',
    role: 'Startup Founder',
    avatar: 'https://media.licdn.com/dms/image/v2/D4D03AQHsP1tAo0qg2w/profile-displayphoto-shrink_400_400/profile-displayphoto-shrink_400_400/0/1699195919809?e=1761177600&v=beta&t=aTiItOjlvKf3rJZbmjnRoc9_0Yb-1EEWtBVJabAyqEQ',
    avatarFallback: 'AS',
    avatarHint: 'profile photo',
    stars: 4,
    text: "We adopted TaskMaster early on, and it's scaled perfectly with our growing team. The assignee management is simple yet powerful.",
  },
  {
    name: 'Chetan Yadav',
    role: 'Cloud Engineer',
    avatar: 'https://res.cloudinary.com/dbq6x3z0x/image/upload/v1758522048/Gemini_Generated_Image_ycat3sycat3sycat_dkoz0v.png',
    avatarFallback: 'MD',
    avatarHint: 'profile photo',
    stars: 5,
    text: "The performance and reliability are top-notch. It's an indispensable tool in our daily workflow.",
  },
  {
    name: 'Estovir Technolgoies',
    role: 'PCB Assembly Industries ',
    avatar: 'https://fplogoimages.withfloats.com/actual/63b3e90ca4c3440001407fbd.png',
    avatarFallback: 'JP',
    avatarHint: 'profile photo',
    stars: 5,
    text: "Managing multiple campaigns is so much easier with TaskMaster. The visualization of progress is fantastic.",
  }
];

export function TestimonialsSection() {
  const plugin = React.useRef(
    Autoplay({ delay: 3500, stopOnInteraction: false })
  );

  const [api, setApi] = React.useState<CarouselApi>();
  const [current, setCurrent] = React.useState(0);

  React.useEffect(() => {
    if (!api) {
      return;
    }

    setCurrent(api.selectedScrollSnap());

    const onSelect = () => {
      setCurrent(api.selectedScrollSnap());
    };

    api.on("select", onSelect);

    return () => {
      api.off("select", onSelect);
    };
  }, [api]);

  return (
    <section id="testimonials" className="w-full py-12 md:py-24 lg:py-32 bg-background">
      <div className="w-full px-[5%]">
        <div className="flex flex-col items-center justify-center space-y-4 text-center mb-12">
          <div className="inline-block rounded-lg bg-accent/10 px-3 py-1 text-sm text-accent font-medium">
            Testimonials
          </div>
          <h2 className="text-3xl font-bold tracking-tighter sm:text-4xl md:text-5xl font-headline">
            Loved by Teams and Individuals
          </h2>
          <p className="mx-auto max-w-[700px] text-muted-foreground md:text-xl/relaxed lg:text-base/relaxed xl:text-xl/relaxed">
            Hear what our users have to say about their experience with TaskMaster.
          </p>
        </div>
        <Carousel
          setApi={setApi}
          plugins={[plugin.current]}
          className="w-full max-w-2xl mx-auto"
          onMouseEnter={plugin.current.stop}
          onMouseLeave={() => plugin.current.play()}
          opts={{
            align: "start",
            loop: true,
          }}
        >
          <CarouselContent className="-ml-4">
            {testimonials.map((testimonial) => (
              <CarouselItem key={testimonial.name} className="pl-4 basis-full">
                <div className="p-2">
                  <Card className="shadow-lg border-border/60">
                    <CardHeader className="pb-4">
                      <div className="flex items-center gap-4">
                        <Avatar className="h-14 w-14">
                          <AvatarImage src={testimonial.avatar} alt={testimonial.name} data-ai-hint={testimonial.avatarHint} />
                          <AvatarFallback>{testimonial.avatarFallback}</AvatarFallback>
                        </Avatar>
                        <div>
                          <CardTitle className="text-lg font-semibold">{testimonial.name}</CardTitle>
                          <p className="text-sm text-muted-foreground">{testimonial.role}</p>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="flex">
                        {Array(testimonial.stars).fill(0).map((_, i) => (
                          <Star key={i} className="h-5 w-5 fill-yellow-400 text-yellow-400" />
                        ))}
                        {Array(5 - testimonial.stars).fill(0).map((_, i) => (
                          <Star key={i + testimonial.stars} className="h-5 w-5 text-muted-foreground" />
                        ))}
                      </div>
                      <p className="text-muted-foreground text-base leading-relaxed">
                        &ldquo;{testimonial.text}&rdquo;
                      </p>
                    </CardContent>
                  </Card>
                </div>
              </CarouselItem>
            ))}
          </CarouselContent>
          <CarouselPrevious className="hidden sm:flex" />
          <CarouselNext className="hidden sm:flex" />
        </Carousel>

        <div className="flex justify-center gap-2 mt-6">
          {testimonials.map((t, index) => (
            <button
              key={t.name}
              type="button"
              onClick={() => api?.scrollTo(index)}
              aria-label={`View testimonial from ${t.name}`}
              className={cn(
                "h-2.5 rounded-full transition-all duration-300",
                current === index ? "w-6 bg-primary" : "w-2.5 bg-muted-foreground/30 hover:bg-muted-foreground/50"
              )}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
