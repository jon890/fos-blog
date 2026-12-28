import * as React from "react";
import { Input as InputPrimitive } from "@base-ui/react/input";

import { cn } from "@/lib/utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "h-11 w-full min-w-0 px-3 border border-mut bg-transparent text-[16px] placeholder:text-mut focus-visible:border-link disabled:cursor-not-allowed disabled:bg-soft disabled:opacity-60 aria-invalid:border-destructive file:mr-3 file:border-0 file:bg-transparent file:font-semibold",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
