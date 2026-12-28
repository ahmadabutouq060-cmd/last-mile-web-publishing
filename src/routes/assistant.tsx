import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { FileText, Paperclip, ShieldCheck, Sparkles, X } from "lucide-react";
import { useState } from "react";
import { useStudyHistory } from "@/hooks/use-study-history";
import { studyTranscript, type StudyTurn } from "@/lib/study-history";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputButton,
  PromptInputFooter,
  PromptInputTextarea,
  PromptInputSubmit,
  usePromptInputAttachments,
  type PromptInputMessage,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { supabase } from "@/integrations/supabase/client";
import { useClinicalAuth } from "@/hooks/use-clinical-auth";
import {
  ATTACHMENT_ACCEPT,
  ATTACHMENT_BUCKET,
  ATTACHMENT_MAX_BYTES,
  ATTACHMENT_TOTAL_BYTES,
  attachmentExtension,
  attachmentProblem,
  studyRequestMessages,
  type StudyAttachment,
} from "@/lib/assistant-attachments";
import { PageHeading } from "@/components/clinical-shell";
import { RolePage, privateHead } from "@/components/role-ui";
import { askStudyAssistant } from "@/lib/dentbridge.functions";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/assistant")({
  component: Page,
  head: privateHead(
    "AI study assistant",
    "Ask about dental concepts, examinations and clinical reasoning. It never reveals case answers.",
  ),
});

type Turn = StudyTurn;
type TutorMode = "ask" | "explain" | "quiz" | "study" | "clinical";
type TutorLevel = "simple" | "bds" | "advanced" | "exam";

function Page() {
  const { tr } = useI18n();
  return (
    <RolePage title={tr("AI study assistant", "مساعد الدراسة الذكي")}>
      <PageHeading
        eyebrow={tr("STUDY SUPPORT", "دعم الدراسة")}
        title={tr("AI study assistant", "مساعد الدراسة الذكي")}
        description={tr(
          "Ask about concepts, examination techniques and how to reason clinically. It has no access to case answers and will not give them. For learning only, not for treating real patients.",
          "اسأل عن المفاهيم وتقنيات الفحص وطريقة التفكير السريري. لا يصل إلى إجابات الحالات ولن يعطيها. للتعلّم فقط، وليس لعلاج مرضى حقيقيين.",
        )}
      />
      <Chat />
    </RolePage>
  );
}

function Chat() {
  const { tr } = useI18n();
  const { user } = useClinicalAuth();
  const { turns, setTurns, ready, storageError } = useStudyHistory(user?.id);
  const [text, setText] = useState("");
  const [mode, setMode] = useState<TutorMode>("ask");
  const [level, setLevel] = useState<TutorLevel>("bds");
  const [useRecentContext, setUseRecentContext] = useState(true);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const ask = useServerFn(askStudyAssistant);
  const m = useMutation({
    mutationFn: (messages: Turn[]) =>
      ask({
        data: {
          messages: useRecentContext ? studyRequestMessages(messages) : messages.slice(-1),
          deidentified: confirmed,
          mode,
          level,
        },
      }),
    onSuccess: (r) => {
      if (r.ok)
        setTurns((t) => [...t, { role: "assistant", content: r.reply, replyId: r.replyId }]);
      else setError(r.error);
    },
    onError: (e: Error) => setError(e.message),
  });
  const send = async ({ files }: PromptInputMessage) => {
    const q = text.trim();
    if (!q || m.isPending || uploading || !user || !ready) return;
    if (files.length && !confirmed) {
      setError(
        tr(
          "Confirm that your files contain no real patient information.",
          "أكّد أن الملفات لا تحتوي على معلومات مرضى حقيقيين.",
        ),
      );
      throw new Error("Confirmation required");
    }
    setError("");
    setUploading(true);
    try {
      const attachments: StudyAttachment[] = [];
      let total = 0;
      for (const file of files) {
        if (!file.url.startsWith("data:") && !file.url.startsWith("blob:"))
          throw new Error(tr("Please select a local study file.", "اختر ملفًا دراسيًا محليًا."));
        const blob = await (await fetch(file.url)).blob();
        const mime = file.mediaType || blob.type;
        const problem = attachmentProblem(mime, blob.size);
        if (problem) throw new Error(problem);
        total += blob.size;
        if (total > ATTACHMENT_TOTAL_BYTES)
          throw new Error(
            tr("Choose files under 10 MB in total.", "اختر ملفات بمجموع أقل من 10 ميغابايت."),
          );
        const path = `${user.id}/${crypto.randomUUID()}.${attachmentExtension(mime)}`;
        const { error: uploadError } = await supabase.storage
          .from(ATTACHMENT_BUCKET)
          .upload(path, blob, { contentType: mime, upsert: false });
        if (uploadError)
          throw new Error(
            tr(
              "The private upload failed. Your question and file selection are kept.",
              "تعذّر الرفع الخاص. تم الاحتفاظ بالسؤال والملفات.",
            ),
          );
        attachments.push({
          path,
          name: (file.filename || "study-file").slice(0, 120),
          mime: mime as StudyAttachment["mime"],
        });
      }
      const next = [...turns, { role: "user" as const, content: q, attachments }];
      setTurns(next);
      setText("");
      setUploading(false);
      await m.mutateAsync(next);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : tr("Could not send the question.", "تعذّر إرسال السؤال."),
      );
      throw e;
    } finally {
      setUploading(false);
    }
  };
  const ideas = [
    tr(
      "How do I tell reversible from irreversible pulpitis?",
      "كيف أفرّق بين التهاب اللب العكوس وغير العكوس؟",
    ),
    tr("What does percussion tenderness suggest?", "ماذا يعني الألم عند القرع؟"),
    tr("Give me a structure for taking a pain history.", "أعطني بنية لأخذ تاريخ الألم."),
  ];
  return (
    <div className="card study-chat mx-auto max-w-4xl">
      <div className="mb-4 flex items-center gap-3 border-b border-border pb-4">
        <img src="/denti-mascot.svg" alt="" className="h-11 w-11 shrink-0" />
        <div className="min-w-0 flex-1">
          <strong>
            {tr("Denti · your dental study companion", "دينتي · رفيقك في دراسة طب الأسنان")}
          </strong>
          <p className="muted text-xs">
            {tr(
              "A friendly tutor for concepts, quizzes and study files",
              "مساعد ودود للمفاهيم والاختبارات والملفات الدراسية",
            )}
          </p>
        </div>
        <ShieldCheck size={18} className="shrink-0 text-primary" />
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <p className="muted" role="status">
          {storageError
            ? tr(
                "Browser storage is unavailable. Export your notes before leaving.",
                "حفظ المتصفح غير متاح. صدّر ملاحظاتك قبل المغادرة.",
              )
            : tr(
                "Saved in this browser tab for your account. Export to keep a copy beyond this session.",
                "محفوظة لحسابك في جلسة هذا التبويب. صدّر نسخة للاحتفاظ بها بعد انتهاء الجلسة.",
              )}
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            className="text-button"
            disabled={!turns.length || m.isPending || uploading}
            onClick={() => {
              setTurns([]);
              setError("");
              setConfirmed(false);
              setUseRecentContext(true);
            }}
          >
            {tr("New chat", "محادثة جديدة")}
          </button>
          <button
            type="button"
            className="text-button"
            disabled={!turns.length}
            onClick={() => {
              const url = URL.createObjectURL(
                new Blob([studyTranscript(turns)], { type: "text/markdown;charset=utf-8" }),
              );
              const link = document.createElement("a");
              link.href = url;
              link.download = "DENTBRIDGE-study.md";
              link.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}
          >
            {tr("Export conversation", "تصدير المحادثة")}
          </button>
        </div>
      </div>
      <Conversation className="study-transcript">
        <ConversationContent className="gap-5" aria-live="polite">
          {!turns.length && (
            <div className="text-center">
              <div className="assistant-empty-icon mx-auto mb-4" aria-hidden="true">
                <Sparkles size={23} />
              </div>
              <p className="mb-2 font-semibold">
                {tr(
                  "Hi, I’m Denti. What are we learning today?",
                  "يا هلا، أنا دينتي. شو بدنا نتعلم اليوم؟",
                )}
              </p>
              <p className="muted text-sm">{tr("Try one of these:", "جرّب أحد هذه الأسئلة:")}</p>
              <div className="assistant-suggestions mt-3 grid gap-2.5 sm:grid-cols-3">
                {ideas.map((i) => (
                  <button key={i} className="assistant-suggestion" onClick={() => setText(i)}>
                    {i}
                  </button>
                ))}
              </div>
            </div>
          )}
          {turns.map((t, i) => (
            <Message key={i} from={t.role} dir="auto">
              <MessageContent>
                {t.role === "assistant" ? (
                  <MessageResponse>{t.content}</MessageResponse>
                ) : (
                  <p className="whitespace-pre-wrap">{t.content}</p>
                )}
                {t.attachments?.map((f) => (
                  <span key={f.path} className="flex items-center gap-2 text-xs">
                    <FileText size={14} />
                    {f.name}
                  </span>
                ))}
              </MessageContent>
            </Message>
          ))}
          {m.isPending && (
            <div className="loading-state !justify-start !p-0" role="status">
              <Shimmer>{tr("Thinking…", "يفكّر…")}</Shimmer>
            </div>
          )}
          {error && (
            <div role="alert" className="error-message">
              {error}
              {turns.at(-1)?.role === "user" && (
                <button
                  type="button"
                  className="outlined-button ms-3"
                  disabled={m.isPending || uploading}
                  onClick={() => {
                    setError("");
                    m.mutate(turns);
                  }}
                >
                  {tr("Retry question", "إعادة المحاولة")}
                </button>
              )}
            </div>
          )}
        </ConversationContent>
        <ConversationScrollButton
          aria-label={tr("Scroll to latest message", "انتقل إلى آخر رسالة")}
        />
      </Conversation>
      <div className="study-composer">
        <div className="mb-3 grid gap-3 sm:grid-cols-2">
          <label className="field text-sm">
            <span>{tr("Denti mode", "طريقة دينتي")}</span>
            <select
              className="select-input"
              value={mode}
              onChange={(event) => setMode(event.target.value as TutorMode)}
              disabled={m.isPending || uploading}
            >
              <option value="ask">{tr("Ask Denti", "اسأل دينتي")}</option>
              <option value="explain">{tr("Explain a topic", "اشرحلي موضوع")}</option>
              <option value="quiz">{tr("Quiz me", "اختبرني")}</option>
              <option value="study">{tr("Study with me", "ادرس معي")}</option>
              <option value="clinical">
                {tr("Clinical reasoning coach", "مدرب التفكير السريري")}
              </option>
            </select>
          </label>
          <label className="field text-sm">
            <span>{tr("Explanation level", "مستوى الشرح")}</span>
            <select
              className="select-input"
              value={level}
              onChange={(event) => setLevel(event.target.value as TutorLevel)}
              disabled={m.isPending || uploading}
            >
              <option value="simple">{tr("Simple", "مبسّط")}</option>
              <option value="bds">{tr("BDS student", "طالب طب أسنان")}</option>
              <option value="advanced">{tr("Advanced clinical", "سريري متقدم")}</option>
              <option value="exam">{tr("Exam focused", "تركيز امتحاني")}</option>
            </select>
          </label>
        </div>
        <label className="mb-3 flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={useRecentContext}
            onChange={(event) => setUseRecentContext(event.target.checked)}
            disabled={m.isPending || uploading}
          />
          <span>
            {tr(
              "Use recent turns from this chat as learning context. Turn off to send only your latest message; New chat clears this tab's history.",
              "استخدم الرسائل الأخيرة من هذه المحادثة كسياق تعليمي. أوقفه لإرسال رسالتك الأخيرة فقط؛ «محادثة جديدة» تمسح سجل هذا التبويب.",
            )}
          </span>
        </label>
        <p className="muted mb-3 text-xs">
          {tr(
            "Files are stored privately and sent to the configured AI provider with your question. Free-tier providers may use content to improve their services. Use fictional or de-identified educational material only. PNG, JPG, WebP, PDF, TXT · 3 per message · 5 MB each.",
            "تُحفظ الملفات بشكل خاص وتُرسل إلى مزوّد الذكاء الاصطناعي المهيأ مع السؤال. قد يستخدم المزوّد المجاني المحتوى لتحسين خدماته. استخدم مواد تعليمية خيالية أو منزوعة الهوية فقط. PNG وJPG وWebP وPDF وTXT · 3 لكل رسالة · 5 ميغابايت لكل ملف.",
          )}
        </p>
        <PromptInput
          onSubmit={send}
          accept={ATTACHMENT_ACCEPT}
          multiple
          maxFiles={3}
          maxFileSize={ATTACHMENT_MAX_BYTES}
          onError={(e) => setError(e.message)}
        >
          <SelectedFiles disabled={m.isPending || uploading} />
          <PromptInputTextarea
            aria-label={tr("Your question", "سؤالك")}
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={m.isPending || uploading}
            maxLength={4000}
            placeholder={tr("Ask a study question…", "اطرح سؤالًا دراسيًا…")}
            dir="auto"
            className="min-h-24"
          />
          <PromptInputFooter className="justify-between">
            <AttachButton disabled={m.isPending || uploading} />
            <PromptInputSubmit
              status={m.isPending || uploading ? "submitted" : "ready"}
              aria-label={tr("Send", "إرسال")}
              disabled={!ready || m.isPending || uploading || !text.trim()}
            />
          </PromptInputFooter>
        </PromptInput>
        <label className="mt-3 flex items-start gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
            disabled={m.isPending || uploading}
            className="mt-0.5"
          />
          {tr(
            "My attachments contain no real patient information or identifiable clinical images.",
            "لا تحتوي ملفاتي على معلومات مرضى حقيقيين أو صور سريرية يمكن التعرف عليها.",
          )}
        </label>
        {uploading && (
          <p role="status" className="muted mt-2 text-xs">
            {tr("Uploading privately…", "جارٍ الرفع الخاص…")}
          </p>
        )}
      </div>
    </div>
  );
}

function AttachButton({ disabled }: { disabled: boolean }) {
  const files = usePromptInputAttachments();
  const { tr } = useI18n();
  return (
    <PromptInputButton
      aria-label={tr("Attach study files", "إرفاق ملفات دراسية")}
      disabled={disabled}
      onClick={() => files.openFileDialog()}
    >
      <Paperclip size={17} />
      <span>{tr("Attach", "إرفاق")}</span>
    </PromptInputButton>
  );
}
function SelectedFiles({ disabled }: { disabled: boolean }) {
  const files = usePromptInputAttachments();
  const { tr } = useI18n();
  if (!files.files.length) return null;
  return (
    <div className="flex w-full flex-wrap gap-2 p-3">
      {files.files.map((f) => (
        <div key={f.id} className="attachment-chip">
          <FileText size={16} />
          <span>{f.filename}</span>
          <button
            type="button"
            disabled={disabled}
            aria-label={`${tr("Remove", "إزالة")} ${f.filename}`}
            onClick={() => files.remove(f.id)}
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
