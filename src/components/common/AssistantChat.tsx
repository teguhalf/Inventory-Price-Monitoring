import { useEffect, useRef, useState } from 'react';
import { Check, Loader2, Send, Sparkles, X, Minus, Bot, PackageSearch, TrendingUp, Plus } from 'lucide-react';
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

const suggestions = [
  { label: 'Cari barang', prompt: 'Tampilkan dan bantu saya mencari barang di inventaris.', icon: PackageSearch },
  { label: 'Analisis harga', prompt: 'Analisis perubahan harga barang terbaru.', icon: TrendingUp },
  { label: 'Tambah barang', prompt: 'Saya ingin menambahkan barang baru ke inventaris.', icon: Plus },
];

export function AssistantChat() {
  const { user, profile, isAdmin } = useAuth();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: 'assistant', content: 'Halo! Saya Rego AI. Saya siap membantu mencari barang, menganalisis perubahan harga, dan menyiapkan perubahan data inventaris.' },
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
        aria-label={open ? 'Tutup Rego AI' : 'Buka Rego AI'}
        aria-expanded={open}
        className="group fixed bottom-5 right-5 z-50 grid h-[68px] w-[68px] place-items-center rounded-full outline-none transition-transform duration-300 hover:scale-105 focus-visible:ring-4 focus-visible:ring-amber-300/50"
      >
        <span className="absolute inset-0 rounded-full bg-amber-400/25 blur-xl transition-opacity duration-300 group-hover:opacity-100" />
        <span className="absolute inset-0 rounded-full border border-white/70 bg-gradient-to-br from-white/80 via-white/25 to-amber-200/50 shadow-[0_10px_35px_rgba(15,23,42,0.22)] backdrop-blur-xl dark:border-white/20 dark:from-slate-700/80 dark:via-slate-800/50 dark:to-amber-500/30" />
        <span className="absolute inset-[7px] rounded-full border border-white/70 bg-gradient-to-br from-amber-200 via-amber-400 to-orange-500 shadow-inner dark:border-white/20 dark:from-amber-300 dark:via-amber-500 dark:to-orange-600" />
        <span className="absolute inset-[12px] rounded-full bg-[radial-gradient(circle_at_32%_25%,rgba(255,255,255,0.95),rgba(255,255,255,0.12)_38%,transparent_62%)]" />
        <span className="relative z-10 flex h-8 w-8 items-center justify-center text-slate-950 drop-shadow-sm transition-transform duration-300 group-hover:rotate-12">
          {open ? <X className="h-6 w-6" /> : <Sparkles className="h-6 w-6" />}
        </span>
        {!open && <span className="absolute -right-0.5 -top-0.5 h-4 w-4 rounded-full border-[3px] border-white bg-emerald-400 shadow-sm dark:border-slate-900" />}
      </button>

      {open && (
        <section
          className="fixed bottom-[104px] right-4 z-50 flex h-[min(700px,calc(100dvh-8rem))] w-[min(430px,calc(100vw-2rem))] flex-col overflow-hidden rounded-[28px] border border-white/70 bg-white/75 shadow-[0_24px_90px_rgba(15,23,42,0.28)] backdrop-blur-2xl dark:border-white/10 dark:bg-slate-950/75"
          aria-label="Chatbot RegoBarang"
        >
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(251,191,36,0.20),transparent_48%),radial-gradient(ellipse_at_bottom_left,rgba(56,189,248,0.10),transparent_45%)]" />
          <header className="relative flex items-center justify-between border-b border-white/60 bg-white/35 px-5 py-4 backdrop-blur-xl dark:border-white/10 dark:bg-white/[0.04]">
            <div className="flex items-center gap-3">
              <span className="relative grid h-11 w-11 place-items-center overflow-hidden rounded-2xl border border-white/70 bg-gradient-to-br from-amber-200 via-amber-400 to-orange-500 text-slate-950 shadow-lg shadow-amber-500/20 dark:border-white/20">
                <span className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,white,transparent_55%)]" />
                <Sparkles className="relative h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">Rego AI</p>
                <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]" /> AI Inventory Assistant</p>
              </div>
            </div>
            <button type="button" onClick={() => setOpen(false)} className="rounded-xl border border-white/70 bg-white/50 p-2 text-slate-500 transition hover:bg-white/80 hover:text-slate-900 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10" aria-label="Minimalkan"><Minus className="h-4 w-4" /></button>
          </header>

          <div className="relative flex-1 space-y-3 overflow-y-auto p-4">
            {messages.map((message, index) => (
              <div key={index} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                {message.role === 'assistant' && (
                  <span className="mr-2 mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border border-white/70 bg-white/65 text-amber-600 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/10 dark:text-amber-300"><Bot className="h-4 w-4" /></span>
                )}
                <div className={`max-w-[84%] whitespace-pre-wrap rounded-[20px] px-4 py-3 text-[13px] leading-relaxed shadow-sm backdrop-blur-xl ${message.role === 'user' ? 'rounded-br-md border border-amber-300/50 bg-gradient-to-br from-amber-300/95 to-orange-400/95 text-slate-950' : 'rounded-bl-md border border-white/70 bg-white/65 text-slate-700 dark:border-white/10 dark:bg-white/[0.07] dark:text-slate-200'}`}>
                  {message.content}
                </div>
              </div>
            ))}

            {messages.length === 1 && !busy && (
              <div className="ml-9 mt-4 space-y-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">Mulai dengan</p>
                {suggestions.map(({ label, prompt: suggestion, icon: Icon }) => (
                  <button key={label} type="button" onClick={() => setInput(suggestion)} className="flex w-full items-center gap-2.5 rounded-2xl border border-white/70 bg-white/45 px-3 py-2.5 text-left text-xs font-medium text-slate-600 shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:bg-white/80 hover:text-slate-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white">
                    <Icon className="h-4 w-4 text-amber-600 dark:text-amber-300" />{label}<span className="ml-auto text-slate-400">↗</span>
                  </button>
                ))}
              </div>
            )}

            {pendingAction && (
              <div className="ml-9 rounded-2xl border border-amber-300/70 bg-amber-50/75 p-3.5 text-slate-800 shadow-sm backdrop-blur-xl dark:border-amber-500/30 dark:bg-amber-950/35 dark:text-slate-100">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-800 dark:text-amber-300">Konfirmasi tindakan</p>
                <p className="mt-1 text-sm font-semibold">{actionLabel}</p>
                {pendingAction.type !== 'soft_delete_item' ? (
                  <dl className="mt-2 space-y-1.5 text-xs">
                    <div className="flex justify-between gap-3"><dt className="text-slate-500">Nama barang</dt><dd className="text-right font-medium">{pendingAction.item_name || '—'}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-slate-500">Kategori</dt><dd className="text-right">{pendingAction.category || '—'}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-slate-500">Harga</dt><dd className="text-right font-medium">{money(pendingAction.current_price)}</dd></div>
                  </dl>
                ) : <p className="mt-1 text-xs">{pendingAction.item_name || pendingAction.item_id}</p>}
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{pendingAction.reason}</p>
                {!isAdmin && <p className="mt-2 text-xs font-medium text-rose-600">Hanya administrator aktif yang dapat mengubah data.</p>}
                <div className="mt-3 flex gap-2">
                  <button type="button" onClick={confirmAction} disabled={!isAdmin || busy} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"><Check className="h-3.5 w-3.5" />Setujui & jalankan</button>
                  <button type="button" onClick={() => setPendingAction(null)} disabled={busy} className="rounded-xl border border-slate-300/80 bg-white/50 px-3 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-white dark:border-white/15 dark:bg-white/5 dark:text-slate-300">Batal</button>
                </div>
              </div>
            )}

            {busy && <div className="ml-9 flex items-center gap-2 rounded-xl border border-white/60 bg-white/45 px-3 py-2 text-xs text-slate-500 backdrop-blur dark:border-white/10 dark:bg-white/5 dark:text-slate-400"><Loader2 className="h-4 w-4 animate-spin text-amber-500" />Sedang memproses...</div>}
            {error && <p role="alert" className="ml-9 rounded-xl border border-rose-200/70 bg-rose-50/80 px-3 py-2.5 text-xs text-rose-700 backdrop-blur dark:border-rose-500/20 dark:bg-rose-950/40 dark:text-rose-300">{error}</p>}
            <div ref={endRef} />
          </div>

          <form onSubmit={(event) => { event.preventDefault(); void sendMessage(); }} className="relative border-t border-white/60 bg-white/35 p-3.5 backdrop-blur-xl dark:border-white/10 dark:bg-white/[0.04]">
            <div className="flex items-end gap-2 rounded-2xl border border-white/80 bg-white/70 p-1.5 shadow-inner shadow-slate-900/[0.03] backdrop-blur-xl focus-within:border-amber-300 dark:border-white/10 dark:bg-slate-900/60">
              <textarea value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void sendMessage(); } }} placeholder="Tanyakan sesuatu ke Rego AI..." rows={1} className="max-h-28 min-h-10 flex-1 resize-y bg-transparent px-2.5 py-2.5 text-sm text-slate-800 outline-none placeholder:text-slate-400 dark:text-white" />
              <button type="submit" disabled={!input.trim() || busy} aria-label="Kirim pesan" className="mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 to-orange-400 text-slate-950 shadow-md shadow-amber-500/20 transition hover:scale-105 disabled:cursor-not-allowed disabled:opacity-40"><Send className="h-4 w-4" /></button>
            </div>
            <p className="mt-2 text-center text-[10px] text-slate-400">Perubahan data hanya dilakukan setelah persetujuan admin.</p>
          </form>
        </section>
      )}
    </>
  );
}
