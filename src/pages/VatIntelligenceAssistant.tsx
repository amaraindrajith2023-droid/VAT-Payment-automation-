import React, { useMemo, useState } from 'react';
import { Sparkles, Send, Bot, User, Lightbulb, AlertCircle } from 'lucide-react';
import { api } from '../services/api.ts';
import { computeVatSummary } from '../utils/vatEngine.ts';
import { formatCurrency, formatPercent } from '../utils/formatters.ts';
import type {
  HistoricalTransactionRecord,
  TransactionRecord,
  VatReturnRecord,
  VatRule
} from '../types/vat.ts';

const SUGGESTED_QUESTIONS = [
  'What was our highest VAT return?',
  'Who is our top supplier?',
  'Who is our top customer?',
  'How many VAT returns were filed?',
  'What is our auto match rate?',
  'What is our VAT recovery ratio?',
  'What is our latest filing period?'
];

interface ChatMessage {
  id: string;
  role: 'assistant' | 'user' | 'error';
  text: string;
}

interface VatIntelligenceAssistantProps {
  transactions: TransactionRecord[];
  historicalTransactions: HistoricalTransactionRecord[];
  vatReturns: VatReturnRecord[];
  rules: VatRule[];
  vatRate: number;
}

export default function VatIntelligenceAssistant({
  transactions,
  historicalTransactions,
  vatReturns,
  rules,
  vatRate
}: VatIntelligenceAssistantProps) {
  const [input, setInput] = useState('');
  const [asking, setAsking] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Hello! I am the VATFlow AI Intelligence Assistant. Ask me any question about your Finnish VAT returns, top suppliers, customers, auto-match rate, recovery ratio, or active ledger.'
    }
  ]);

  const activeSummary = useMemo(
    () => computeVatSummary(transactions, vatRate),
    [transactions, vatRate]
  );

  async function handleAsk(questionText: string) {
    const trimmed = questionText.trim();
    if (!trimmed || asking) return;

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text: trimmed };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setAsking(true);

    try {
      const res = await api.askAssistant(trimmed);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.answer
        }
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'error',
          text: (err as Error).message || 'Unable to reach VAT Intelligence Assistant.'
        }
      ]);
    } finally {
      setAsking(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Copilot Prompts & Grounded Context Snapshot */}
      <aside className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-[#1976d2]/10 text-[#1976d2]">
            <Lightbulb className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Example Questions</h2>
            <p className="text-xs text-slate-500">Query live workspace records</p>
          </div>
        </div>

        <div className="space-y-2">
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={asking}
              onClick={() => handleAsk(q)}
              className="w-full text-left px-3.5 py-2.5 rounded-lg border border-slate-200 hover:border-[#1976d2] hover:bg-blue-50/50 text-xs font-semibold text-slate-700 hover:text-[#1976d2] transition-colors disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>

        <div className="pt-4 border-t border-slate-200 text-xs text-slate-600 space-y-2">
          <div className="font-bold text-slate-800">Grounded Data Summary</div>
          <div className="flex justify-between">
            <span>Active Transactions</span>
            <span className="font-mono font-semibold tabular-nums">{transactions.length}</span>
          </div>
          <div className="flex justify-between">
            <span>Archived Records</span>
            <span className="font-mono font-semibold tabular-nums">
              {historicalTransactions.length}
            </span>
          </div>
          <div className="flex justify-between">
            <span>Filed VAT Returns</span>
            <span className="font-mono font-semibold tabular-nums">{vatReturns.length}</span>
          </div>
          <div className="flex justify-between">
            <span>Classification Rules</span>
            <span className="font-mono font-semibold tabular-nums">{rules.length}</span>
          </div>
          <div className="flex justify-between">
            <span>Auto Match Rate</span>
            <span className="font-mono font-semibold tabular-nums">
              {formatPercent(activeSummary.autoMatchRate)}
            </span>
          </div>
          <div className="flex justify-between">
            <span>Net VAT Liability</span>
            <span className="font-mono font-semibold tabular-nums">
              {formatCurrency(activeSummary.vatPayable)}
            </span>
          </div>
        </div>
      </aside>

      {/* Copilot Chat Panel */}
      <section className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col h-[640px] overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-[#1976d2]">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-bold text-base">VAT Intelligence Assistant</h2>
              <p className="text-xs text-slate-300">
                Answers grounded in your live VATFlow database
              </p>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-slate-50">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex items-start gap-3 ${msg.role === 'user' ? 'justify-end' : ''}`}
            >
              {msg.role === 'assistant' && (
                <div className="w-8 h-8 rounded-lg bg-[#1976d2] text-white flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
              )}
              {msg.role === 'error' && (
                <div className="w-8 h-8 rounded-lg bg-red-600 text-white flex items-center justify-center shrink-0">
                  <AlertCircle className="w-4 h-4" />
                </div>
              )}

              <div
                className={`max-w-[82%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-[#1976d2] text-white'
                    : msg.role === 'error'
                      ? 'bg-red-50 border border-red-200 text-red-800'
                      : 'bg-white border border-slate-200 text-slate-800 shadow-xs'
                }`}
              >
                <FormattedText text={msg.text} />
              </div>

              {msg.role === 'user' && (
                <div className="w-8 h-8 rounded-lg bg-slate-800 text-white flex items-center justify-center shrink-0">
                  <User className="w-4 h-4" />
                </div>
              )}
            </div>
          ))}

          {asking && (
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#1976d2] text-white flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div className="rounded-xl px-4 py-3 text-sm bg-white border border-slate-200 text-slate-500">
                Analyzing VAT ledger &amp; return history...
              </div>
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk(input);
          }}
          className="p-4 border-t border-slate-200 bg-white flex items-center gap-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about VAT returns, suppliers, customers, auto match rate..."
            className="flex-1 px-4 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#1976d2]/20 focus:border-[#1976d2]"
          />
          <button
            type="submit"
            disabled={asking || !input.trim()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1976d2] hover:bg-[#1565c0] text-white text-sm font-semibold transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Send className="w-4 h-4" />
            <span>Ask</span>
          </button>
        </form>
      </section>
    </div>
  );
}

function FormattedText({ text }: { text: string }) {
  const parts = String(text).split(/(\*\*.*?\*\*)/g);
  return (
    <>
      {parts.map((part, i) =>
        part.startsWith('**') && part.endsWith('**') ? (
          <strong key={i} className="font-bold">
            {part.slice(2, -2)}
          </strong>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
}
