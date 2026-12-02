// A button that shows only an icon. `alt` is required: it is the tooltip and the name that screen readers
// read, so no icon button can go without a label.
import type { LucideIcon } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Keys } from './Keys';
import type { Shortcut } from './shortcuts';

interface IconButtonProps extends Omit<ComponentProps<typeof Button>, 'title' | 'aria-label' | 'children' | 'className'> {
  icon: LucideIcon;
  /** Tooltip and accessible name, for example "Full screen". */
  alt: string;
  /** Shows the keys of this shortcut in the tooltip. */
  shortcut?: Shortcut;
  className?: string;
}

export function IconButton({ icon: Icon, alt, shortcut, variant = 'ghost', size = 'icon-sm', className, ...rest }: IconButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger render={<Button variant={variant} size={size} aria-label={alt} className={cn(variant === 'ghost' && 'text-muted-foreground', className)} {...rest} />}>
        <Icon aria-hidden="true" className="icon" />
      </TooltipTrigger>
      <TooltipContent>{alt}{shortcut && <Keys id={shortcut} />}</TooltipContent>
    </Tooltip>
  );
}
