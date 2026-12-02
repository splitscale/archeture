// A button that shows only an icon. `alt` is required: it is the tooltip and the name that screen readers
// read, so no icon button can go without a label.
import type { LucideIcon } from 'lucide-react';
import type { ButtonHTMLAttributes } from 'react';

interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'title' | 'aria-label' | 'children'> {
  icon: LucideIcon;
  /** Tooltip and accessible name, for example "Full screen". */
  alt: string;
  /** Icon size in px. Default 16. */
  size?: number;
  /** ghost (default): no border until hover. outline: a thin border. primary: a dark border, for the main action. */
  variant?: 'ghost' | 'outline' | 'primary';
  /** Size and corner classes, which this component never sets itself (two Tailwind classes for one
      property would conflict). Default: a 28px rounded square. */
  className?: string;
}

const BASE = 'inline-flex shrink-0 items-center justify-center p-0 disabled:cursor-default disabled:opacity-40';
const VARIANT = {
  ghost: 'border-0 bg-transparent text-muted hover:bg-soft hover:text-ink',
  outline: 'border border-line bg-page text-ink hover:bg-soft',
  primary: 'border border-ink bg-page text-ink hover:bg-soft',
};

export function IconButton({ icon: Icon, alt, size = 16, variant = 'ghost', className = 'h-7 w-7 rounded-lg', type = 'button', ...rest }: IconButtonProps) {
  return (
    <button type={type} title={alt} aria-label={alt} className={`${BASE} ${VARIANT[variant]} ${className}`} {...rest}>
      <Icon size={size} className="icon" aria-hidden="true" />
    </button>
  );
}
