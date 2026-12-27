import { ChevronDown, Headset } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, Input, Notice, SectionHeader } from '../../components/ui/index.ts';
import { detectSensitiveChatInput } from '../../config/chatbotUi.ts';
import { POLICIES_TBD } from '../../config/policies.ts';

interface LocalSupportTicket {
  id: string;
  subject: string;
  message: string;
  status: 'open';
  createdAt: string;
}

const FAQ_ITEMS: ReadonlyArray<{ q: string; a: string }> = [
  {
    q: 'How does Mobix verify battery health?',
    a: 'Every listing shows battery health alongside its exact source: manufacturer diagnostic, inspection partner check, seller declared, or unverified.',
  },
  {
    q: 'Can I return a phone after delivery?',
    a: `Return eligibility depends on the confirmed store policy. ${POLICIES_TBD.returnWindowHours.label}.`,
  },
  {
    q: 'How do selling and exchange work?',
    a: 'Submit your device specs from Sell a Phone for moderator review, or open Exchange to move from an estimate to partner inspection and final offer.',
  },
  {
    q: 'Does Mobix store my card number, CVV, or UPI PIN?',
    a: 'Never. Checkout and support forms actively block card numbers, CVV, OTPs, passwords, and UPI PINs.',
  },
];

export function SupportOverviewPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [tickets, setTickets] = useState<LocalSupportTicket[]>([]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanSubject = subject.trim();
    const cleanMessage = message.trim();

    if (cleanSubject.length < 3 || cleanMessage.length < 5) {
      setErrorText('Enter a subject (3+ characters) and message (5+ characters).');
      return;
    }

    const sensitive = detectSensitiveChatInput(`${cleanSubject} ${cleanMessage}`);
    if (sensitive.blocked) {
      setErrorText(`Sensitive details blocked: ${sensitive.reasons.join(' · ')}. Remove them before submitting.`);
      return;
    }

    setErrorText(null);
    setTickets((prev) => [
      {
        id: `TKT-${String(prev.length + 1).padStart(4, '0')}`,
        subject: cleanSubject,
        message: cleanMessage,
        status: 'open',
        createdAt: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      },
      ...prev,
    ]);
    setSubject('');
    setMessage('');
  };

  return (
    <div className="space-y-8">
      <SectionHeader
        as="h1"
        title="Help & Support"
        description="Transparent policy status, frequently asked questions, and support ticket submission."
      />

      <Notice tone="warning" title="Support channels & hours pending confirmation">
        {POLICIES_TBD.supportHoursAndChannels.label}. Never include OTPs, passwords, PINs, or card
        numbers in any support message.
      </Notice>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="mobix-card-hover space-y-2">
          <h2 className="text-base font-bold text-[#0C1E28] dark:text-[#F4F8FB]">Returns &amp; Warranty</h2>
          <p className="text-sm text-[#456272] dark:text-[#A9C0CD]">{POLICIES_TBD.returnWindowHours.label}.</p>
          <p className="text-sm text-[#456272] dark:text-[#A9C0CD]">{POLICIES_TBD.warrantyPolicy.label}.</p>
        </Card>

        <Card className="mobix-card-hover space-y-2">
          <h2 className="text-base font-bold text-[#0C1E28] dark:text-[#F4F8FB]">Delivery &amp; Reservations</h2>
          <p className="text-sm text-[#456272] dark:text-[#A9C0CD]">{POLICIES_TBD.deliverySlaAndFees.label}.</p>
          <p className="text-sm text-[#456272] dark:text-[#A9C0CD]">{POLICIES_TBD.reservationAmountMinor.label}.</p>
        </Card>

        <Card className="mobix-card-hover space-y-2">
          <h2 className="text-base font-bold text-[#0C1E28] dark:text-[#F4F8FB]">Selling &amp; Exchange</h2>
          <p className="text-sm text-[#456272] dark:text-[#A9C0CD]">{POLICIES_TBD.sellVerificationRules.label}.</p>
          <p className="text-sm text-[#456272] dark:text-[#A9C0CD]">
            {POLICIES_TBD.exchangeInspectionPolicy.label}.
          </p>
        </Card>

        <Card className="mobix-card-hover space-y-2">
          <h2 className="text-base font-bold text-[#0C1E28] dark:text-[#F4F8FB]">Approved Help Knowledge Base</h2>
          <p className="text-sm text-[#456272] dark:text-[#A9C0CD]">
            The AI assistant only searches approved customer-facing help articles under{' '}
            <code className="font-mono text-xs text-[#A36900] dark:text-[#F5B700]">knowledge/approved/</code>. Internal
            specification docs are excluded.
          </p>
        </Card>
      </div>

      {/* Interactive FAQ Accordion */}
      <section className="space-y-4">
        <SectionHeader title="Frequently asked questions" />
        <div className="border border-[#0C1E28]/14 dark:border-white/14 rounded-2xl divide-y divide-[#0C1E28]/10 dark:divide-white/10 bg-white/65 dark:bg-[#0B1A24]/55 backdrop-blur-xl overflow-hidden">
          {FAQ_ITEMS.map((item, idx) => {
            const expanded = openFaq === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpenFaq(expanded ? null : idx)}
                  className="w-full min-h-12 px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-white/60 dark:hover:bg-white/5 transition-colors duration-150 cursor-pointer"
                >
                  <span className="text-sm font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#456272] dark:text-[#A9C0CD] transition-transform duration-200 ${
                      expanded ? 'rotate-180 text-[#B47A00] dark:text-[#F5B700]' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {expanded && (
                  <div className="mobix-msg-in px-5 pb-4 text-sm text-[#314E5E] dark:text-[#C8DCE6] leading-relaxed">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Interactive Support Ticket Form */}
      <section className="space-y-4">
        <SectionHeader
          title="Open a support ticket"
          description="Submit a question about an order, listing, or exchange."
        />
        <Card className="space-y-4 max-w-2xl">
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Subject"
              placeholder="Example: Question about battery verification"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
            <div className="flex flex-col gap-1.5">
              <label htmlFor="support-message" className="text-sm font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
                Message
              </label>
              <textarea
                id="support-message"
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe how our team can help (do not share OTP, PIN, or card details)."
                className="rounded-xl border border-[#0C1E28]/14 dark:border-white/16 bg-white/75 dark:bg-[#08151E]/55 px-4 py-3 text-sm text-[#0C1E28] dark:text-[#F4F8FB] placeholder:text-[#66808E] dark:placeholder:text-[#86A1B0] hover:border-[#0C1E28]/25 dark:hover:border-white/28 focus:border-[#B47A00] dark:focus:border-[#F5B700] transition-colors duration-150"
              />
            </div>
            {errorText && (
              <Notice tone="error" title="Could not submit ticket">
                {errorText}
              </Notice>
            )}
            <Button type="submit" variant="primary">
              <Headset className="h-4 w-4" aria-hidden="true" />
              <span>Submit support ticket</span>
            </Button>
          </form>

          {tickets.length > 0 && (
            <div className="border-t border-[#0C1E28]/12 dark:border-white/12 pt-4 space-y-3">
              <h3 className="text-sm font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">Your session tickets</h3>
              {tickets.map((t) => (
                <div
                  key={t.id}
                  className="mobix-msg-in rounded-xl border border-[#0C1E28]/12 dark:border-white/14 bg-white/60 dark:bg-[#08151E]/50 p-3.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">{t.id}</span>
                    <span className="font-medium text-[#A36900] dark:text-[#F5B700] uppercase">{t.status}</span>
                  </div>
                  <p className="text-sm font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">{t.subject}</p>
                  <p className="text-xs text-[#314E5E] dark:text-[#C8DCE6]">{t.message}</p>
                  <p className="text-[11px] text-[#456272] dark:text-[#A9C0CD]">Submitted at {t.createdAt}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </section>
    </div>
  );
}
