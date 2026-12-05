
import { type ToasterProps, Toaster as Sonner } from "sonner";

import { useTheme } from "@/design-system";
import { cn } from "@/lib/utils";

const Toaster = ({ className, style, ...props }: ToasterProps) => {
  const { colorMode } = useTheme();

  return (
    <Sonner
      theme={colorMode === "dark" ? "dark" : "light"}
      className={cn("toaster group", className)}
      style={
        {
          "--normal-bg": "var(--surface2)",
          "--normal-text": "var(--text)",
          "--normal-border": "var(--line-strong)",
          "--success-bg": "var(--surface2)",
          "--success-border": "var(--line-strong)",
          "--success-text": "var(--text)",
          ...style,
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: '!rounded-3xl !shadow-none',
          success: '!border-[var(--success-border)] !bg-[var(--success-bg)] !text-[var(--success-text)]',
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
