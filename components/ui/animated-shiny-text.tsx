import { ComponentPropsWithoutRef, CSSProperties, FC } from "react"

import { cn } from "@/lib/utils"

export interface AnimatedShinyTextProps extends ComponentPropsWithoutRef<"span"> {
  shimmerWidth?: number
  shimmerDuration?: number
  shimmerClassName?: string
  textClassName?: string
}

export const AnimatedShinyText: FC<AnimatedShinyTextProps> = ({
  children,
  className,
  shimmerClassName,
  textClassName,
  shimmerWidth = 100,
  shimmerDuration = 3.2,
  ...props
}) => {
  const resolvedShimmerWidth = Math.min(240, Math.max(120, shimmerWidth))

  return (
    <span className={cn("relative inline-block", className)} {...props}>
      <span className={cn("relative z-[1]", textClassName)}>{children}</span>
      <span
        aria-hidden="true"
        style={
          {
            animation: `kora-shiny-sweep ${shimmerDuration}s cubic-bezier(0.4, 0, 0.2, 1) infinite`,
            willChange: "background-position",
            backgroundImage:
              "linear-gradient(110deg, rgba(255,255,255,0) 30%, rgba(255,255,255,0.38) 43%, rgba(255,255,255,1) 50%, rgba(255,255,255,0.38) 57%, rgba(255,255,255,0) 70%)",
            backgroundSize: `${resolvedShimmerWidth}px 100%`,
            backgroundRepeat: "no-repeat",
            backgroundClip: "text",
            WebkitBackgroundClip: "text",
            color: "transparent",
            WebkitTextFillColor: "transparent",
            opacity: 1,
          } as CSSProperties
        }
        className={cn(
          "pointer-events-none absolute inset-0 z-[2] select-none",
          shimmerClassName
        )}
      >
        {children}
      </span>
    </span>
  )
}
