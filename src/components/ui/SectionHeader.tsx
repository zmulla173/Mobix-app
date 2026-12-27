import type { ReactNode } from 'react';

interface SectionHeaderProps {
  title: string;
  description?: string;
  action?: ReactNode;
  as?: 'h1' | 'h2' | 'h3';
}

export function SectionHeader({
  title,
  description,
  action,
  as = 'h2',
}: SectionHeaderProps) {
  const Heading = as;
  const headingSize =
    as === 'h1'
      ? 'text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0C1E28] dark:text-[#F4F8FB] uppercase'
      : as === 'h2'
        ? 'text-lg sm:text-xl font-extrabold tracking-tight text-[#0C1E28] dark:text-[#F4F8FB] uppercase'
        : 'text-base font-bold text-[#0C1E28] dark:text-[#F4F8FB]';

  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[#0C1E28]/10 dark:border-white/14">
      <div className="space-y-1 max-w-2xl">
        <Heading className={headingSize}>{title}</Heading>
        {description && <p className="text-sm text-[#456272] dark:text-[#A9C0CD]">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
