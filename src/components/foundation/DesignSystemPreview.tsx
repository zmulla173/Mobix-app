import { useState } from 'react';
import { contrastRatio } from '../../config/a11y.ts';
import { BRAND } from '../../config/brand.ts';
import { useTheme } from '../../hooks/useTheme.tsx';
import { MobixWordmark } from '../brand/MobixWordmark.tsx';
import {
  Button,
  Card,
  Drawer,
  EmptyState,
  ErrorState,
  Input,
  Notice,
  SectionHeader,
  Skeleton,
} from '../ui/index.ts';

interface DesignSystemPreviewProps {
  onReplayIntro: () => void;
}

const SWATCHES = [
  { name: 'Black', hex: BRAND.colors.black, usage: 'Desktop sidebar, primary headers, high-contrast actions' },
  { name: 'Mobix Red', hex: BRAND.colors.red, usage: 'Signature "x", active markers, key highlights' },
  { name: 'White', hex: BRAND.colors.white, usage: 'Main gallery canvas, product cards, inputs' },
] as const;

export function DesignSystemPreview({ onReplayIntro }: DesignSystemPreviewProps) {
  const { theme } = useTheme();
  const [sampleInput, setSampleInput] = useState('');
  const [inputError, setInputError] = useState<string | undefined>(undefined);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const validateSample = () => {
    if (!sampleInput.trim()) {
      setInputError('Enter a phone model or brand name to continue.');
      setActionMessage(null);
      return;
    }
    setInputError(undefined);
    setActionMessage(`Validated sample input: "${sampleInput.trim()}".`);
  };

  return (
    <div className="space-y-10">
      <SectionHeader
        as="h1"
        title="Mobix UI Foundation"
        description="Architectural monochrome design tokens, brand wordmark, accessible controls, state components, and skippable opening animation."
        action={
          <Button variant="primary" onClick={onReplayIntro}>
            Replay opening intro
          </Button>
        }
      />

      <section className="space-y-4">
        <SectionHeader title="01. Brand & Palette" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card surface="white" className="flex flex-col items-start justify-center gap-3">
            <MobixWordmark tone={theme === 'dark' ? 'dark' : 'light'} size="lg" />
            <p className="text-sm text-[#456272] dark:text-[#A9C0CD]">
              Primary frosted surface wordmark · Adaptive ink with signature accent mark.
            </p>
          </Card>
          <Card surface="dark" className="flex flex-col items-start justify-center gap-3">
            <MobixWordmark tone="dark" size="lg" />
            <p className="text-sm text-[#C8DCE6]">
              Deep frosted surface wordmark · High-contrast ink on atmospheric ocean slate.
            </p>
          </Card>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          {SWATCHES.map((swatch) => {
            const onWhite = contrastRatio(swatch.hex, '#FFFFFF').toFixed(2);
            const onBlack = contrastRatio(swatch.hex, '#000000').toFixed(2);
            return (
              <Card key={swatch.hex} className="space-y-3">
                <div
                  className="h-16 w-full rounded-xl border border-[#0C1E28]/14 dark:border-white/14"
                  style={{ backgroundColor: swatch.hex }}
                />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">{swatch.name}</p>
                  <p className="text-xs font-mono tabular-nums text-[#456272] dark:text-[#A9C0CD]">
                    {swatch.hex} · vs white {onWhite}:1 · vs black {onBlack}:1
                  </p>
                  <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">{swatch.usage}</p>
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      <section className="space-y-4">
        <SectionHeader
          title="02. Controls & Accessibility"
          description="Minimum 48px touch targets, clear focus rings, and plain-language validation messages."
        />
        <Card className="space-y-6">
          <div className="flex flex-wrap gap-3">
            <Button variant="primary" onClick={() => setActionMessage('Primary CTA triggered.')}>
              Sell a phone
            </Button>
            <Button variant="dark" onClick={() => setActionMessage('Dark action triggered.')}>
              Browse phones
            </Button>
            <Button variant="secondary" onClick={() => setDrawerOpen(true)}>
              Open drawer
            </Button>
            <Button variant="ghost" onClick={() => setActionMessage('Ghost action triggered.')}>
              Reset preview
            </Button>
          </div>

          <div className="max-w-md space-y-3">
            <Input
              label="Search model test field"
              placeholder="e.g. Pixel 8 or Galaxy S24"
              helperText="Try submitting empty to inspect the linked error message."
              value={sampleInput}
              error={inputError}
              onChange={(event) => {
                setSampleInput(event.target.value);
                if (inputError) setInputError(undefined);
              }}
            />
            <Button variant="dark" onClick={validateSample}>
              Validate field
            </Button>
          </div>

          {actionMessage && (
            <Notice tone="success" title="Interaction recorded">
              {actionMessage}
            </Notice>
          )}
        </Card>
      </section>

      <section className="space-y-4">
        <SectionHeader
          title="03. Required States & Static Motion Slots"
          description="Phone image and battery placeholders never pulse or animate."
        />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="space-y-4">
            <p className="text-sm font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">Static Loading Slots</p>
            <Skeleton
              slot="phone-image"
              className="h-32 w-full"
              label="Loading phone image placeholder"
            />
            <Skeleton
              slot="battery-info"
              className="h-5 w-2/3"
              label="Loading battery information placeholder"
            />
            <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
              No pulse or scale animation on phone image or battery health slots.
            </p>
          </Card>

          <EmptyState
            title="No phones selected"
            description="Empty states explain why nothing appears and offer a direct next step."
            actionLabel="Test action"
            onAction={() => setActionMessage('Empty state action triggered.')}
          />

          <ErrorState
            description="Error states explain the issue in plain language and offer a retry button."
            onRetry={() => setActionMessage('Retry action triggered.')}
          />
        </div>
      </section>

      <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title="Sample Drawer" tone={theme}>
        <div className="space-y-4">
          <p className="text-sm text-[#314E5E] dark:text-[#C8DCE6] leading-relaxed">
            Press Escape, click the close button, or click outside to dismiss. Reused for mobile
            navigation, filters, quick view, and drawers.
          </p>
          <Button variant="primary" fullWidth onClick={() => setDrawerOpen(false)}>
            Close drawer
          </Button>
        </div>
      </Drawer>
    </div>
  );
}
