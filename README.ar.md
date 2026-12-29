<div dir="rtl" align="center">

<img src="assets/readme-title-ar.svg" alt="تيكستورو - TEXTORO" width="460" />

**استوديو تحريك النصوص والصناديق التفاعلية والحركة الفيزيائية وقوالب الموغرت لبرنامج Adobe After Effects**

[![الإصدار](https://img.shields.io/badge/%D8%A7%D9%84%D8%A5%D8%B5%D8%AF%D8%A7%D8%B1-1.1.0-10b981?style=flat-square)](#)
[![After Effects](https://img.shields.io/badge/After%20Effects-2020%20--%202025%2B-1e293b?style=flat-square)](#المتطلبات)
[![اللغات](https://img.shields.io/badge/%D8%A7%D9%84%D9%86%D8%B5%D9%88%D8%B5-%D8%B9%D8%B1%D8%A8%D9%8A%20%D9%88%D8%A5%D9%86%D8%AC%D9%84%D9%8A%D8%B2%D9%8A-10b981?style=flat-square)](#)
[![MOGRT](https://img.shields.io/badge/Premiere%20Pro-%D8%AC%D8%A7%D9%87%D8%B2%20%D9%84%D9%84%D9%85%D9%88%D8%BA%D8%B1%D8%AA-1e293b?style=flat-square)](#)
[![الترخيص](https://img.shields.io/badge/%D8%A7%D9%84%D8%AA%D8%B1%D8%AE%D9%8A%D8%B5-MIT-10b981?style=flat-square)](LICENSE)

[English](README.md) · **العربية**

</div>

---

<div dir="rtl">

## نبذة عن الإضافة

**تيكستورو (TEXTORO)** هي إضافة متكاملة لتحريك النصوص داخل **Adobe After Effects**، صُممت لمصممي الموشن جرافيك وصنّاع المحتوى لإنجاز عناوين احترافية بسرعة وسلاسة: كتابة آلية ذكية، صناديق نص متجاوبة، حركات فيزيائية ناعمة، وقوالب **MOGRT** جاهزة لـ **Premiere Pro** — مع دعم أصلي متقن للغتين **العربية** و**الإنجليزية**.

---

## أبرز المميزات

- **الكتابة الآلية والتحكم الحي بالنصوص**
  تحريك النص حرفاً بحرف أو كلمة بكلمة مع مؤشرات كتابة مخصصة، وميض مرن، ضبابية دخول وخروج ناعمة، وتتابع تلقائي للأسطر المتعددة، مع تحكم مباشر في حجم الخط والتباعد والألوان ودعم كامل للغة العربية والنصوص المختلطة.

- **صناديق نص ذكية ومتجاوبة**
  إنشاء صناديق خلفية ثنائية وثلاثية الأبعاد تتكيّف تلقائياً مع حجم النص، مع تدوير دائري تلقائي ذكي (Auto Pill)، وتحكم مستقل بكل زاوية من الزوايا الأربع، تفعيل وإخفاء كل ضلع من الحدود على حدة، محاذاة الحدود (داخل / وسط / خارج)، خطوط متقطعة، قص المسارات (Trim Paths)، وتحكم منفصل في شفافية التعبئة والحدود.

- **مكتبة قوالب (56 بريست جاهز) بمعاينة حية**
  تصفح **56 بريستاً مدمجاً** تغطي فئات **النصوص (Type) والصناديق (Box) والتركيبات (Compound) والحركات (Motion) والقوالب الكاملة (Templates)** مع حفظ قوالبك وتصديرها وتنظيمها في المفضلة ومعاينة متحركة فورية داخل اللوحة، والتبديل بنقرة واحدة بين **العربية** و**الإنجليزية**.

- **حركة سلسة ومحرك فيزياء**
  تحريك الموقع والحجم والدوران والشفافية لمرحلتي الدخول والخروج باستخدام منحنيات تسهيل احترافية أو فيزياء زنبركية تحليلية مع 6 إعدادات سريعة ومعاملات قابلة للضبط (الصلابة، التخميد، الكتلة، السرعة) وأوضاع ربط ثلاثية (عكس Mirror / استمرار Continue / مستقل Custom).

- **إدارة ذكية للـ Markers**
  تصفية وإزاحة ومحاذاة وتوزيع علامات التوقيت عبر عدة طبقات في وقت واحد بدقة إطار كاملة لمختلف معدلات الإطارات.

- **منشئ قوالب MOGRT المدمج**
  اختيار الخصائص التي تريد تمريرها لقالب Premiere Pro وتسميتها وترتيبها بسهولة، مع ضبط مناطق الحماية الزمنية للدخول والخروج، واختيار صورة الغلاف تلقائياً، وقوائم منسدلة أصلية (Native Dropdowns)، وتصدير قوالب `.mogrt` نظيفة وجاهزة للاستخدام الفوري.

---

## المتطلبات

- برنامج **Adobe After Effects** إصدار 2020 (v17.0) أو أحدث (على Windows وmacOS).

---

## التثبيت

1. انسخ مجلد `TEXTORO` إلى مسار إضافات Adobe CEP:
   - **Windows:** `C:\Program Files (x86)\Common Files\Adobe\CEP\extensions\TEXTORO`
   - **macOS:** `/Library/Application Support/Adobe/CEP/extensions/TEXTORO`
2. للتثبيت اليدوي (نسخة غير موقّعة)، فعّل `PlayerDebugMode` مرة واحدة (غير مطلوب عند تثبيت ملف `.zxp` موقّع):
   - **Windows (PowerShell):**
     ```powershell
     9..12 | ForEach-Object { reg add "HKCU\Software\Adobe\CSXS.$_" /v PlayerDebugMode /t REG_SZ /d 1 /f }
     ```
   - **macOS (Terminal):**
     ```bash
     for v in 9 10 11 12; do defaults write com.adobe.CSXS.$v PlayerDebugMode 1; done
     ```
3. أعد تشغيل **Adobe After Effects**.
4. افتح الإضافة من القائمة: **Window ← Extensions ← TEXTORO**.

---

## المصدر المفتوح والترخيص

إضافة **TEXTORO** مفتوحة المصدر ومرخّصة بموجب رخصة [MIT License](LICENSE). نرحّب بمساهمات المطورين والإبلاغ عن الأخطاء وطلبات الدمج — راجع دليل المساهمة في [CONTRIBUTING.md](CONTRIBUTING.md).

---

</div>

<div align="center">

تطوير **WittyBrandCode** · [github.com/wittybrandcode/TEXTORO](https://github.com/wittybrandcode/TEXTORO)

</div>
