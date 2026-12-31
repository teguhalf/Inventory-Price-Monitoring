import { useEffect, useRef, useState } from 'react';
import { Bot, Check, Loader2, MessageCircle, Send, Sparkles, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../services/supabase';

type ChatAction = {
  type: 'create_item' | 'update_item' | 'soft_delete_item';
  item_id: string | null;
  item_code: string | null;
  item_name: string | null;
  category: string | null;
  specification: string | null;
  unit: string | null;
  current_price: number | null;
  photo_path: string | null;
  reason: string;
};

type ChatMessage = { role: 'user' | 'assistant'; content: string };
type ChatResponse = { reply: string; action: ChatAction | null };

const money = (value: number | null) =>
  value == null ? '—' : new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value);

export function AssistantChat() {
  const { user, profile, isAdmin } = useAuth();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: 'assistant', content: 'Halo! Saya asisten RegoBarang. Saya bisa membantu mencari barang, menganalisis perubahan harga, dan menyiapkan perubahan data inventaris.' },
  ]);
  const [pendingAction, setPendingAction] = useState<ChatAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, open, pendingAction]);

  async function invokeAssistant(payload: Record<string, unknown>) {
    const { data, error: invokeError } = await supabase.functions.invoke('chat-assistant', { body: payload });
    if (invokeError) throw new Error(invokeError.message || 'Gagal menghubungi asisten.');
    if (data?.error) throw new Error(data.error);
    return data as ChatResponse;
  }

  async function sendMessage() {
    const prompt = input.trim();
    if (!prompt || busy || !user) return;
    setInput('');
    setError('');
    setPendingAction(null);
    const nextMessages: ChatMessage[] = [...messages, { role: 'user', content: prompt }];
    setMessages(nextMessages);
    setBusy(true);
    try {
      const [{ data: items, error: itemsError }, { data: history, error: historyError }] = await Promise.all([
        supabase.from('items').select('id,item_code,item_name,category,specification,unit,current_price,is_active,updated_at').order('updated_at', { ascending: false }).limit(150),
        supabase.from('price_history').select('item_id,old_price,new_price,change_note,change_type,changed_at,items(item_code,item_name)').order('changed_at', { ascending: false }).limit(150),
      ]);
      if (itemsError) throw itemsError;
      if (historyError) throw historyError;
      const result = await invokeAssistant({
        messages: nextMessages.slice(-12),
        context: { items: items ?? [], price_history: history ?? [], user_role: profile?.role ?? 'user' },
      });
      setMessages((current) => [...current, { role: 'assistant', content: result.reply }]);
      setPendingAction(result.action ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setBusy(false);
    }
  }

  async function confirmAction() {
    if (!pendingAction || busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await invokeAssistant({ approvedAction: pendingAction });
      setMessages((current) => [...current, { role: 'assistant', content: result.reply }]);
      setPendingAction(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjalankan perubahan.');
    } finally {
      setBusy(false);
    }
  }

  const actionLabel = pendingAction?.type === 'create_item'
    ? 'Tambah barang'
    : pendingAction?.type === 'update_item'
      ? 'Perbarui barang'
      : 'Arsipkan barang';

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={open ? 'Tutup asisten AI' : 'Buka asisten AI'}
        className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-tag-ink text-white shadow-xl transition hover:scale-105 hover:shadow-2xl"
      >
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
      </button>

      {open && (
        <section className="fixed bottom-24 right-4 z-40 flex h-[min(680px,calc(100dvh-8rem))] w-[min(420px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900" aria-label="Chatbot RegoBarang">
          <header className="flex items-center justify-between bg-tag-ink px-4 py-3 text-white">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10"><Bot className="h-5 w-5" /></span>
              <div><p className="text-sm font-semibold">Asisten RegoBarang</p><p className="text-[11px] text-white/65">AI Inventory Assistant</p></div>
            </div>
            <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-2 hover:bg-white/10" aria-label="Tutup"><X className="h-4 w-4" /></button>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-3 dark:bg-slate-950/50">
            {messages.map((message, index) => (
              <div key={index} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${message.role === 'user' ? 'rounded-br-md bg-tag-ink text-white' : 'rounded-bl-md border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}>
                  {message.role === 'assistant' && <Sparkles className="mb-1 inline h-3.5 w-3.5 text-amber-500" />}
                  {message.content}
                </div>
              </div>
            ))}

            {pendingAction && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-slate-800 dark:border-amber-700 dark:bg-amber-950/30 dark:text-slate-100">
                <p className="text-xs font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">Konfirmasi tindakan</p>
                <p className="mt-1 text-sm font-semibold">{actionLabel}</p>
                {pendingAction.type !== 'soft_delete_item' ? (
                  <dl className="mt-2 space-y-1 text-xs">
                    <div className="flex justify-between gap-3"><dt className="text-slate-500">Nama barang</dt><dd className="text-right font-medium">{pendingAction.item_name || '—'}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-slate-500">Kategori</dt><dd className="text-right">{pendingAction.category || '—'}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-slate-500">Harga</dt><dd className="text-right font-medium">{money(pendingAction.current_price)}</dd></div>
                  </dl>
                ) : <p className="mt-1 text-xs">{pendingAction.item_name || pendingAction.item_id}</p>}
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{pendingAction.reason}</p>
                {!isAdmin && <p className="mt-2 text-xs font-medium text-rose-600">Hanya administrator aktif yang dapat mengubah data.</p>}
                <div className="mt-3 flex gap-2">
                  <button type="button" onClick={confirmAction} disabled={!isAdmin || busy} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"><Check className="h-3.5 w-3.5" />Setujui & jalankan</button>
                  <button type="button" onClick={() => setPendingAction(null)} disabled={busy} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold dark:border-slate-600">Batal</button>
                </div>
              </div>
            )}

            {busy && <div className="flex items-center gap-2 text-xs text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Sedang memproses...</div>}
            {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">{error}</p>}
            <div ref={endRef} />
          </div>

          <form onSubmit={(event) => { event.preventDefault(); void sendMessage(); }} className="flex items-end gap-2 border-t border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
            <textarea value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void sendMessage(); } }} placeholder="Tanyakan data atau minta perubahan..." rows={1} className="max-h-28 min-h-10 flex-1 resize-y rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-slate-500 dark:border-slate-700 dark:bg-slate-800" />
            <button type="submit" disabled={!input.trim() || busy} aria-label="Kirim pesan" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-tag-ink text-white hover:opacity-90 disabled:opacity-40"><Send className="h-4 w-4" /></button>
          </form>
          <p className="bg-white px-3 pb-2 text-[10px] text-slate-400 dark:bg-slate-900">Perubahan data hanya dilakukan setelah persetujuan admin.</p>
        </section>
      )}
    </>
  );
}
