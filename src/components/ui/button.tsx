import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center border-[1.5px] border-transparent text-[15.5px] font-semibold whitespace-nowrap select-none disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-field text-on-field hover:bg-ink hover:text-bg",
        outline: "border-ink hover:bg-ink hover:text-bg aria-expanded:bg-ink aria-expanded:text-bg",
        // 색 바탕(FieldSection) 위에 놓는 단추. 바탕이 주제 색이면 hover 의 글자색을 그 색으로 넘긴다.
        field: "border-on-field text-on-field hover:bg-on-field hover:text-field",
        secondary: "bg-soft text-ink hover:bg-line",
        ghost: "hover:bg-soft aria-expanded:bg-soft",
        destructive: "border-destructive text-destructive hover:bg-destructive hover:text-bg",
        link: "border-0 px-0! text-link underline underline-offset-[6px] hover:decoration-2",
      },
      size: {
        xs: "h-7 gap-1 px-2 text-[13px] [&_svg:not([class*='size-'])]:size-3",
        sm: "h-9 gap-1 px-3 text-[14.5px] [&_svg:not([class*='size-'])]:size-3.5",
        default: "h-11 gap-1.5 px-4",
        lg: "h-12 gap-2 px-5 text-[17px]",
        "icon-xs": "size-7 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-9",
        icon: "size-11",
        "icon-lg": "size-12",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
