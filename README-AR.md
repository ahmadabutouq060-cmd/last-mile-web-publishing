# DENTBRIDGE

منصة تعليم طب أسنان ثنائية اللغة، مبنية باستخدام TanStack Start وReact وTypeScript وSupabase/Lovable Cloud وLovable AI Gateway.

## مصدر المشروع الحالي

- المستودع الخاص: [ahmadabutouq060-cmd/last-mile-web-publishing](https://github.com/ahmadabutouq060-cmd/last-mile-web-publishing)
- فرع العمل: `codex/dashboard-reliability`
- محرر Lovable: [المشروع a1476705-7bf8-4dc6-9921-8408fece312c](https://lovable.dev/projects/a1476705-7bf8-4dc6-9921-8408fece312c)
- رابط التطبيق المرشح: [last-mile-web-publishing.lovable.app](https://last-mile-web-publishing.lovable.app/)

لم نتحقق أن `dentbridge-learning-studio.lovable.app` هو النشر نفسه. المشروع الذي راجعناه في Lovable ما زال على نسخة فرع `main`؛ لا ندّعي أن فرع العمل الحالي منشور.

## التشغيل محليًا

يتضمن المستودع ملف القفل `bun.lock`. ثبّت Bun ثم نفّذ:

```powershell
bun install --frozen-lockfile
Copy-Item .env.example .env
bun run dev
```

أدخل الإعدادات الصحيحة التي يوفّرها مالك المشروع داخل `.env` المحلي فقط، ولا ترفع هذا الملف إلى Git. القيم التي تبدأ بـ`VITE_` تصل إلى المتصفح، لذلك لا تضع فيها أسرار الخادم. يجب ضبط `SUPABASE_SERVICE_ROLE_KEY` و`LOVABLE_API_KEY` كأسرار خادم عبر إعداد Lovable المعتمد. اضبط `APP_URL` على عنوان الموقع الرسمي مع HTTPS قبل إرسال الدعوات الحية.

إرسال الدعوات يعتمد على مزوّد البريد في Supabase Auth. إعداد SMTP وقوائم روابط إعادة التوجيه يتم في مشروع Supabase الصحيح؛ التطبيق لا يقرأ `SMTP_*` أو `RESEND_API_KEY`.

## الفحوص

```powershell
npm test
npx tsc --noEmit
npm run lint -- --quiet
npm run build -- --logLevel error
```

لا يحتوي `package.json` على سكربتي `typecheck` أو `format:check`؛ شُغّل `npx tsc --noEmit` و`npx prettier --check .` مباشرة. راجع `DENTBRIDGE_TEST_REPORT.md` لنتائج الفحوصات الحالية.

## قاعدة البيانات والنشر

تنص `AGENTS.md` على أن تغييرات المخطط والسياسات تُنفذ من خلال Lovable. ملف `LOVABLE-FOLLOW-UP.md` مقترح فقط؛ لا تشغّل SQL على الإنتاج. أكّد مشروع Lovable/Supabase المقصود، واستخدم نسخة staging، واختبر الأدوار والعزل بين الجامعات قبل النشر.
