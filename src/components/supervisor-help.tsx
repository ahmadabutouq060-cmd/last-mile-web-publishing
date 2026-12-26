import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { LifeBuoy, Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { HELP_STATUSES, type HelpStatus } from "@/lib/additive-db";
import {
  createHelpRequest,
  getMyHelpRequests,
  getSupervisorHelpQueue,
  respondToHelpRequest,
  updateHelpRequestStatus,
} from "@/lib/dentbridge.functions";
import { useI18n } from "@/lib/i18n";

function statusTone(status: string) {
  if (status === "Resolved" || status === "Answered") return "approved";
  if (status === "In Progress") return "pending";
  return "neutral";
}

export function RequestSupervisorHelpButton({
  caseId,
  encounterId,
}: {
  caseId: string;
  encounterId: string;
}) {
  const { tr } = useI18n();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const createFn = useServerFn(createHelpRequest);
  const listFn = useServerFn(getMyHelpRequests);

  const history = useQuery({
    queryKey: ["help-requests", "mine"],
    queryFn: () => listFn(),
    enabled: open,
  });

  const submit = useMutation({
    mutationFn: () => createFn({ data: { caseId, encounterId, question: question.trim() } }),
    onSuccess: async () => {
      setQuestion("");
      toast.success(
        tr("Your request was sent to your supervising doctor.", "تم إرسال طلبك إلى طبيبك المشرف."),
      );
      await qc.invalidateQueries({ queryKey: ["help-requests", "mine"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const caseRequests = (history.data ?? []).filter(
    (r) => r.encounter_id === encounterId || r.case_id === caseId,
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" className="outlined-button">
          <LifeBuoy size={16} />
          {tr("Request Supervisor Help", "اطلب مساعدة المشرف")}
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{tr("Request Supervisor Help", "طلب مساعدة المشرف")}</DialogTitle>
          <DialogDescription>
            {tr(
              "Send a question to your assigned doctor (or university administrator if none is assigned). Never enter real patient data.",
              "أرسل سؤالًا إلى طبيبك المشرف (أو مدير الجامعة إن لم يُعيَّن طبيب). لا تُدخل بيانات مرضى حقيقيين.",
            )}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            if (question.trim().length < 5) return;
            submit.mutate();
          }}
        >
          <textarea
            rows={3}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            minLength={5}
            maxLength={4000}
            required
            dir="auto"
            placeholder={tr(
              "Describe what you need help with in this case…",
              "اشرح النقطة التي تحتاج مساعدة فيها ضمن هذه الحالة…",
            )}
            className="w-full rounded-md border border-border bg-background p-3 text-sm"
          />
          <button
            type="submit"
            className="primary-button justify-self-end"
            disabled={submit.isPending || question.trim().length < 5}
          >
            <Send size={15} className="flip-rtl" />
            {submit.isPending ? tr("Sending…", "جارٍ الإرسال…") : tr("Send request", "إرسال الطلب")}
          </button>
        </form>

        <div className="mt-4 border-t border-border pt-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {tr("Your requests for this case", "طلباتك لهذه الحالة")}
          </h3>
          {history.isLoading ? (
            <p className="muted mt-2 text-xs">{tr("Loading…", "جارٍ التحميل…")}</p>
          ) : history.isError ? (
            <p className="mt-2 text-xs text-destructive">
              {tr("Could not load previous requests.", "تعذّر تحميل الطلبات السابقة.")}
            </p>
          ) : caseRequests.length === 0 ? (
            <p className="muted mt-2 text-xs">
              {tr("No help requests submitted yet.", "لم تُرسل أي طلبات مساعدة بعد.")}
            </p>
          ) : (
            <ul className="mt-2 grid max-h-56 gap-2 overflow-auto text-xs">
              {caseRequests.map((r) => (
                <li key={r.id} className="rounded-md border border-border p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`status-badge text-[10px] ${statusTone(r.status)}`}>
                      {r.status}
                    </span>
                    <span className="muted">{new Date(r.created_at).toLocaleDateString()}</span>
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap" dir="auto">
                    {r.question}
                  </p>
                  {r.responses.map((resp) => (
                    <div key={resp.id} className="mt-2 rounded bg-accent p-2">
                      <p className="whitespace-pre-wrap" dir="auto">
                        {resp.body}
                      </p>
                    </div>
                  ))}
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function DoctorHelpQueue() {
  const { tr } = useI18n();
  const qc = useQueryClient();
  const listFn = useServerFn(getSupervisorHelpQueue);
  const replyFn = useServerFn(respondToHelpRequest);
  const statusFn = useServerFn(updateHelpRequestStatus);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const queue = useQuery({
    queryKey: ["doctor", "help-requests"],
    queryFn: () => listFn(),
  });

  const reply = useMutation({
    mutationFn: (vars: { requestId: string; body: string }) =>
      replyFn({ data: { requestId: vars.requestId, body: vars.body, status: "Answered" } }),
    onSuccess: async (_, vars) => {
      setDrafts((prev) => ({ ...prev, [vars.requestId]: "" }));
      toast.success(tr("Response sent.", "تم إرسال الرد."));
      await qc.invalidateQueries({ queryKey: ["doctor", "help-requests"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const setStatus = useMutation({
    mutationFn: (vars: { requestId: string; status: HelpStatus }) => statusFn({ data: vars }),
    onSuccess: async () => {
      toast.success(tr("Status updated.", "تم تحديث الحالة."));
      await qc.invalidateQueries({ queryKey: ["doctor", "help-requests"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (queue.isLoading) {
    return (
      <div className="card text-sm">
        <p className="muted">{tr("Loading help requests…", "جارٍ تحميل طلبات المساعدة…")}</p>
      </div>
    );
  }
  if (queue.isError) {
    return (
      <div className="info-banner" role="alert">
        {tr("Could not load supervisor help requests.", "تعذّر تحميل طلبات مساعدة المشرف.")}
      </div>
    );
  }
  const rows = queue.data ?? [];
  if (!rows.length) {
    return (
      <div className="card text-sm">
        <p className="muted">
          {tr("No supervisor help requests from your students.", "لا توجد طلبات مساعدة من طلابك.")}
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-3">
      {rows.map((r) => (
        <article key={r.id} className="card grid gap-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <strong>{r.student_name}</strong>
              <span className="muted ms-2 text-xs">{new Date(r.created_at).toLocaleString()}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`status-badge text-[11px] ${statusTone(r.status)}`}>{r.status}</span>
              <select
                aria-label={tr("Request status", "حالة الطلب")}
                className="rounded border border-border bg-background px-2 py-1 text-xs"
                value={r.status}
                disabled={setStatus.isPending}
                onChange={(e) =>
                  setStatus.mutate({ requestId: r.id, status: e.target.value as HelpStatus })
                }
              >
                {HELP_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className="whitespace-pre-wrap" dir="auto">
            {r.question}
          </p>
          {r.responses.length > 0 && (
            <ul className="grid gap-1.5 border-s-2 border-primary/30 ps-3 text-xs">
              {r.responses.map((resp) => (
                <li key={resp.id} className="whitespace-pre-wrap" dir="auto">
                  {resp.body}
                </li>
              ))}
            </ul>
          )}
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              const body = (drafts[r.id] ?? "").trim();
              if (!body) return;
              reply.mutate({ requestId: r.id, body });
            }}
          >
            <input
              type="text"
              dir="auto"
              value={drafts[r.id] ?? ""}
              onChange={(e) => setDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))}
              placeholder={tr("Write guidance for the student…", "اكتب توجيهًا للطالب…")}
              className="min-w-[200px] flex-1 rounded-md border border-border bg-background px-3 py-1.5 text-sm"
            />
            <button
              type="submit"
              className="primary-button"
              disabled={reply.isPending || !(drafts[r.id] ?? "").trim()}
            >
              {tr("Reply", "رد")}
            </button>
          </form>
        </article>
      ))}
    </div>
  );
}

export function StudentHelpHistory() {
  const { tr } = useI18n();
  const listFn = useServerFn(getMyHelpRequests);
  const history = useQuery({
    queryKey: ["help-requests", "mine"],
    queryFn: () => listFn(),
  });

  if (history.isLoading) {
    return (
      <section className="card mt-6">
        <p className="muted text-sm">
          {tr("Loading your supervisor help requests…", "جارٍ تحميل طلبات مساعدة المشرف…")}
        </p>
      </section>
    );
  }
  if (history.isError) {
    return (
      <div className="info-banner mt-6" role="alert">
        {tr("Could not load your supervisor help requests.", "تعذّر تحميل طلبات مساعدة المشرف.")}
      </div>
    );
  }
  const rows = history.data ?? [];
  return (
    <section className="card mt-6">
      <h2 className="card-title">{tr("My supervisor help requests", "طلبات مساعدة المشرف")}</h2>
      {rows.length === 0 ? (
        <p className="muted mt-2 text-sm">
          {tr(
            "You have not submitted any supervisor help requests yet. Open a clinical case to ask your supervising doctor.",
            "لم تُرسل أي طلبات مساعدة بعد. افتح حالة سريرية لسؤال طبيبك المشرف.",
          )}
        </p>
      ) : (
        <ul className="mt-3 grid gap-3 text-sm">
          {rows.map((r) => (
            <li key={r.id} className="rounded-lg border border-border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`status-badge text-[11px] ${statusTone(r.status)}`}>
                  {r.status}
                </span>
                <span className="muted text-xs">{new Date(r.created_at).toLocaleString()}</span>
              </div>
              <p className="mt-1.5 whitespace-pre-wrap" dir="auto">
                {r.question}
              </p>
              {r.responses.length > 0 && (
                <ul className="mt-2 grid gap-1.5 border-s-2 border-primary/30 ps-3 text-xs">
                  {r.responses.map((resp) => (
                    <li key={resp.id} className="whitespace-pre-wrap" dir="auto">
                      {resp.body}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
