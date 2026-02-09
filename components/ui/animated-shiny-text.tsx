import { ComponentPropsWithoutRef, CSSProperties, FC } from "react"

import { cn } from "@/lib/utils"

export interface AnimatedShinyTextProps extends ComponentPropsWithoutRef<"span"> {
  shimmerWidth?: number
  animationDuration?: number
}

export const AnimatedShinyText: FC<AnimatedShinyTextProps> = ({
  children,
  className,
  shimmerWidth = 100,
  animationDuration = 2.6,
  ...props
}) => {
  return (
    <span
      style={
        {
          "--shiny-width": `${shimmerWidth}px`,
          "--shiny-duration": `${animationDuration}s`,
        } as CSSProperties
      }
      className={cn(
        "inline-block text-transparent",

        // Shine effect
        "animate-shiny-text [animation-duration:var(--shiny-duration)] [animation-timing-function:linear] [background-size:var(--shiny-width)_100%] bg-clip-text [background-position:0_0] bg-no-repeat",

        // Shine gradient
        "bg-gradient-to-r from-white/30 via-white via-50% to-white/30",

        className
      )}
      {...props}
    >
      {children}
    </span>
  )
}
