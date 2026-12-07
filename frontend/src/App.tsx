import { useEffect, useRef, useState } from 'react';
import { BarChart3, Loader2, Menu, ShieldCheck, Sparkles, User } from 'lucide-react';
import { AssistantMessageCard } from './components/AssistantMessageCard';
import { ChatComposer } from './components/ChatComposer';
import { ErrorMessageCard } from './components/ErrorMessageCard';
import { Sidebar } from './components/Sidebar';
import { ToastBanner } from './components/ToastBanner';
import { useAppDispatch, useAppSelector } from './store';
import {
  clearConversation,
  clearToast,
  copyOutputRequested,
  setDraftQuestion,
  submitQuestionRequested
} from './store/chatSlice';
import { fetchSchemaRequested } from './store/schemaSlice';

const HERO_PROMPTS = [
  {
    title: 'Monthly Onboarding Trend',
    question: 'Show monthly onboarding applications by customer segment.'
  },
  {
    title: 'Branch Rejection Rates',
    question: 'Which branches have the highest rejection rate?'
  },
  {
    title: 'Retail vs SME Volumes',
    question: 'Compare retail and SME onboarding volumes.'
  },
  {
    title: 'Top 5 Customers by Value',
    question: 'Show the top five customers by transaction value.'
  }
];

export function App() {
  const dispatch = useAppDispatch();
  const { messages, draftQuestion, isSubmitting, toast } = useAppSelector(
    (state) => state.chat
  );
  const {
    overview: schemaOverview,
    isLoading: isSchemaLoading,
    error: schemaError
  } = useAppSelector((state) => state.schema);

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    dispatch(fetchSchemaRequested());
  }, [dispatch]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSubmitting]);

  const handleAsk = (question: string) => {
    dispatch(submitQuestionRequested({ question }));
  };

  const handleCopyText = (label: string, content: string) => {
    dispatch(copyOutputRequested({ kind: 'text', label, content }));
  };

  const handleCopyChart = (elementId: string, label: string) => {
    dispatch(copyOutputRequested({ kind: 'chart', elementId, label }));
  };

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      <Sidebar
        schema={schemaOverview}
        isLoading={isSchemaLoading}
        error={schemaError}
        isSubmitting={isSubmitting}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onSelectQuestion={handleAsk}
        onNewChat={() => dispatch(clearConversation())}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Open datasets sidebar"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Conversational Data Analyst
              </h2>
              <p className="text-xs text-slate-500">
                Ask natural-language questions across branches, customers, onboarding, and transactions
              </p>
            </div>
          </div>

          <div className="hidden items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800 sm:inline-flex">
            <ShieldCheck className="h-3.5 w-3.5 text-teal-600" />
            <span>Read-Only Validated SQL</span>
          </div>
        </header>

        {/* Main Chat Scroll Area */}
        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
          <div className="mx-auto max-w-4xl space-y-5">
            {messages.length === 0 ? (
              <section className="py-8 sm:py-12">
                <div className="mx-auto max-w-2xl text-center">
                  <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-sm">
                    <BarChart3 className="h-6 w-6" />
                  </div>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                    Ask your banking data anything
                  </h1>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                    Query onboarding applications, branch rejection metrics, customer
                    segments, and transaction values in plain English. Every query is
                    validated as read-only SQL and returned with KPIs, interactive
                    charts, and exportable tables.
                  </p>
                </div>

                <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {HERO_PROMPTS.map((item) => (
                    <button
                      key={item.question}
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleAsk(item.question)}
                      className="group rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-2xs transition hover:border-teal-400 hover:shadow-sm disabled:opacity-50"
                    >
                      <div className="flex items-center gap-2 text-xs font-semibold text-teal-700">
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>{item.title}</span>
                      </div>
                      <p className="mt-1.5 text-sm font-medium text-slate-800 group-hover:text-slate-950">
                        {item.question}
                      </p>
                    </button>
                  ))}
                </div>
              </section>
            ) : (
              messages.map((message) => {
                if (message.role === 'user') {
                  return (
                    <div key={message.id} className="flex justify-end">
                      <div className="flex max-w-2xl items-start gap-2.5 rounded-2xl rounded-tr-sm bg-slate-900 px-4 py-3 text-sm text-white shadow-xs">
                        <User className="mt-0.5 h-4 w-4 shrink-0 text-teal-400" />
                        <p className="leading-relaxed">{message.question}</p>
                      </div>
                    </div>
                  );
                }

                if (message.role === 'error') {
                  return (
                    <ErrorMessageCard
                      key={message.id}
                      error={message.error}
                      isSubmitting={isSubmitting}
                      onSelectSuggestion={handleAsk}
                    />
                  );
                }

                return (
                  <AssistantMessageCard
                    key={message.id}
                    result={message.result}
                    isSubmitting={isSubmitting}
                    onCopyText={handleCopyText}
                    onCopyChart={handleCopyChart}
                    onSelectFollowUp={handleAsk}
                  />
                );
              })
            )}

            {isSubmitting && (
              <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm text-slate-600 shadow-xs">
                <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
                <span>
                  Determining relevant datasets, validating read-only SQL, and preparing visualisations...
                </span>
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>
        </main>

        {/* Bottom Input Composer */}
        <ChatComposer
          value={draftQuestion}
          isSubmitting={isSubmitting}
          onChange={(val) => dispatch(setDraftQuestion(val))}
          onSubmit={handleAsk}
        />
      </div>

      <ToastBanner toast={toast} onDismiss={() => dispatch(clearToast())} />
    </div>
  );
}

export default App;
