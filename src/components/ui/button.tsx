import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-semibold transition-[transform,background-color] duration-120 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus aria-invalid:outline-destructive active:scale-[0.97] motion-reduce:active:scale-100",
  {
    variants: {
      variant: {
        default: "rounded-[28px] bg-cta text-cta-fg hover:bg-cta/90",
        destructive:
          "rounded-[28px] bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline:
          "rounded-[28px] border border-line-strong bg-transparent text-foreground",
        secondary:
          "rounded-3xl bg-surface2 text-foreground hover:bg-surface2/90",
        ghost: "rounded-3xl hover:bg-surface2 text-foreground",
        link: "text-brand-accent underline-offset-4 hover:underline",
        pill: "w-full min-h-14 rounded-[28px] bg-cta text-cta-fg text-base font-bold gap-2",
        soft: "rounded-3xl bg-surface2 text-foreground font-semibold",
        'soft-purple':
          "rounded-3xl bg-surface2 text-foreground font-semibold",
        tonal: "rounded-3xl bg-surface2 text-foreground font-semibold",
        define:
          "min-h-11 rounded-[22px] bg-surface2 px-4 text-sm font-bold text-foreground",
      },
      size: {
        default: "h-12 px-4 py-2 has-[>svg]:px-3",
        sm: "h-11 rounded-[22px] gap-1.5 px-3 has-[>svg]:px-2.5 text-sm font-bold",
        lg: "h-14 rounded-[28px] px-6 has-[>svg]:px-4 text-base font-bold",
        icon: "size-11 rounded-full bg-surface text-foreground",
        "icon-tonal": "size-11 rounded-full bg-surface2 text-sage",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot : "button";

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
