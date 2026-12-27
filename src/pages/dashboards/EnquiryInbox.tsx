import { MessageSquare, Send } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, EmptyState } from '../../components/ui/index.ts';
import type { EnquiryThread } from '../../types/domain.ts';

interface EnquiryInboxProps {
  threads: readonly EnquiryThread[];
  role: 'buyer' | 'seller' | 'admin';
  emptyTitle?: string;
  emptyDescription?: string;
  onReply: (thread: EnquiryThread, messageText: string) => Promise<void>;
}

/**
 * Reusable buyer-seller enquiry & messaging thread viewer.
 * Enforces Firestore access scoping (buyer, seller, or admin only).
 */
export function EnquiryInbox({
  threads,
  role,
  emptyTitle = 'No enquiries yet',
  emptyDescription = 'Messages between buyers and sellers will appear here.',
  onReply,
}: EnquiryInboxProps) {
  const [selectedId, setSelectedId] = useState<string | null>(threads[0]?.id ?? null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const activeThread = threads.find((t) => t.id === selectedId) ?? threads[0] ?? null;

  if (threads.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  const handleSend = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeThread || !draft.trim()) return;
    setSending(true);
    try {
      await onReply(activeThread, draft.trim());
      setDraft('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <Card className="p-3 space-y-2 lg:col-span-1">
        <p className="px-2 text-xs font-semibold uppercase tracking-wider text-[#456272] dark:text-[#A9C0CD]">
          Threads ({threads.length})
        </p>
        <div className="space-y-1.5 max-h-[420px] overflow-y-auto">
          {threads.map((thread) => {
            const active = activeThread?.id === thread.id;
            return (
              <button
                key={thread.id}
                type="button"
                onClick={() => setSelectedId(thread.id)}
                className={`w-full text-left rounded-xl p-3 border cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#0C1E28] border-[#0C1E28] text-white dark:bg-[#1D2B42] dark:border-[#60A5FA]/60 dark:text-white'
                    : 'bg-white/60 dark:bg-[#08151E]/50 border-[#0C1E28]/12 dark:border-white/14 text-[#0C1E28] dark:text-[#F4F8FB] hover:border-[#B47A00]/60 dark:hover:border-[#F5B700]/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold truncate">{thread.phoneTitle}</span>
                  <span
                    className={`font-mono text-[10px] uppercase font-semibold shrink-0 ${
                      active ? 'text-[#CBE4F2] dark:text-[#93C5FD]' : 'text-[#456272] dark:text-[#A9C0CD]'
                    }`}
                  >
                    {thread.status}
                  </span>
                </div>
                <p className={`text-[11px] mt-1 truncate ${active ? 'text-[#DCE8EF] dark:text-[#C8DCE6]' : 'text-[#456272] dark:text-[#A9C0CD]'}`}>
                  {role === 'seller' ? thread.buyerName : thread.sellerName} · {thread.lastMessage}
                </p>
              </button>
            );
          })}
        </div>
      </Card>

      <Card className="lg:col-span-2 flex flex-col justify-between gap-4 min-h-[340px]">
        {activeThread && (
          <>
            <div className="border-b border-[#0C1E28]/12 dark:border-white/12 pb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <MessageSquare className="h-4 w-4 text-[#A36900] dark:text-[#F5B700] shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB] truncate">{activeThread.phoneTitle}</p>
                  <p className="text-xs text-[#456272] dark:text-[#A9C0CD] truncate">
                    Buyer: {activeThread.buyerName} · Seller: {activeThread.sellerName}
                    {activeThread.isDemoListing ? ' · DEMO listing' : ''}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex-1 space-y-3 max-h-[280px] overflow-y-auto pr-1">
              {activeThread.messages.map((msg, idx) => (
                <div
                  key={`${msg.sentAt}-${idx}`}
                  className={`rounded-xl p-3 max-w-[85%] text-xs space-y-1 ${
                    msg.senderRole === role
                      ? 'ml-auto bg-[#0C1E28] text-white dark:bg-[#F5B700] dark:text-[#0B1820]'
                      : 'bg-white/65 dark:bg-[#08151E]/55 border border-[#0C1E28]/12 dark:border-white/14 text-[#0C1E28] dark:text-[#F4F8FB]'
                  }`}
                >
                  <p className={`font-semibold ${msg.senderRole === role ? 'text-white dark:text-[#0B1820]' : 'text-[#0C1E28] dark:text-[#F4F8FB]'}`}>
                    {msg.senderLabel}{' '}
                    <span className={`font-normal ${msg.senderRole === role ? 'text-[#CBE4F2] dark:text-[#1E293B]' : 'text-[#456272] dark:text-[#A9C0CD]'}`}>
                      ({msg.senderRole})
                    </span>
                  </p>
                  <p className="leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                </div>
              ))}
            </div>

            {activeThread.status !== 'closed' && (
              <form onSubmit={(e) => void handleSend(e)} className="flex gap-2 pt-2 border-t border-[#0C1E28]/12 dark:border-white/12">
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a reply..."
                  className="flex-1 min-h-11 rounded-xl border border-[#0C1E28]/14 dark:border-white/16 bg-white/75 dark:bg-[#08151E]/55 px-4 text-sm text-[#0C1E28] dark:text-[#F4F8FB] placeholder:text-[#66808E] dark:placeholder:text-[#86A1B0] focus:border-[#B47A00] dark:focus:border-[#F5B700]"
                />
                <Button type="submit" variant="primary" disabled={sending || !draft.trim()}>
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>Send</span>
                </Button>
              </form>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
