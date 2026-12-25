"use client"

/**
 * Tabs with a sliding active indicator.
 *
 * The indicator is a framer-motion shared-layout element (transform-only
 * animation) rendered inside the active trigger; it glides between triggers
 * when the selection changes. The app shell's MotionConfig reducedMotion="user"
 * makes it jump instead of glide for reduced-motion visitors. Radix still owns
 * selection, keyboard handling and ARIA.
 */
import * as React from "react"
import * as TabsPrimitive from "@radix-ui/react-tabs"
import { LayoutGroup, motion } from "framer-motion"

import { cn } from "@/lib/utils"

const TabsValueContext = React.createContext<string | undefined>(undefined)

function Tabs({
  className,
  value,
  defaultValue,
  onValueChange,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  const [inner, setInner] = React.useState(defaultValue)
  const current = value ?? inner
  const groupId = React.useId()

  return (
    <TabsValueContext.Provider value={current}>
      <LayoutGroup id={groupId}>
        <TabsPrimitive.Root
          data-slot="tabs"
          className={cn("flex flex-col gap-3", className)}
          value={value}
          defaultValue={defaultValue}
          onValueChange={(next) => {
            setInner(next)
            onValueChange?.(next)
          }}
          {...props}
        />
      </LayoutGroup>
    </TabsValueContext.Provider>
  )
}

function TabsList({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn(
        "text-muted-foreground inline-flex min-h-10 w-fit max-w-full flex-wrap items-center justify-start gap-1 rounded-xl border border-border/70 bg-muted/70 p-1 shadow-[inset_0_1px_2px_rgba(11,37,69,0.06)]",
        className
      )}
      {...props}
    />
  )
}

function TabsTrigger({
  className,
  children,
  value,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  const current = React.useContext(TabsValueContext)
  const active = current !== undefined && current === value

  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      value={value}
      className={cn(
        "relative isolate inline-flex min-h-8 max-w-full flex-[1_0_auto] items-center justify-center gap-1.5 rounded-lg px-3 py-1 text-center text-sm font-medium whitespace-normal break-words text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        // Plain highlight when the selection is not known (fully controlled
        // from outside without a value, which Radix allows).
        current === undefined && "data-[state=active]:bg-card data-[state=active]:shadow-sm",
        className
      )}
      {...props}
    >
      {active ? (
        <motion.span
          layoutId="tabs-indicator"
          aria-hidden="true"
          className="absolute inset-0 -z-10 rounded-lg border border-border/60 bg-card shadow-[0_1px_2px_rgba(11,37,69,0.08),0_4px_10px_-6px_rgba(11,37,69,0.25)]"
          transition={{ type: "spring", stiffness: 420, damping: 36, mass: 0.8 }}
        />
      ) : null}
      {children}
    </TabsPrimitive.Trigger>
  )
}

function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn(
        "flex-1 outline-none motion-safe:data-[state=active]:animate-in motion-safe:data-[state=active]:fade-in-0 motion-safe:data-[state=active]:slide-in-from-bottom-1 motion-safe:data-[state=active]:duration-300",
        className
      )}
      {...props}
    />
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent }
