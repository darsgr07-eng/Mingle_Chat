import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Code2,
  Copy,
  Cpu,
  Crown,
  Globe,
  Layers,
  Loader2,
  Mail,
  MessageSquare,
  Music,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { ASSETS } from '../lib/seedData';

const SUPPORT_EMAIL = 'support.nexxora.msd@gmail.com';

interface NexxoraWebsiteProps {
  onBack?: () => void;
}

type WorkCategory = 'all' | 'web' | 'mobile' | 'automation';

interface CaseStudy {
  id: string;
  category: Exclude<WorkCategory, 'all'>;
  categoryLabel: string;
  year: string;
  client: string;
  title: string;
  outcomeMetric: string;
  summary: string;
}

const CAPABILITIES = [
  {
    number: '01.',
    title: 'Custom Web Platforms & SaaS Engineering',
    description:
      'Production web applications engineered with React, TypeScript, and resilient cloud backends built for real customer traffic and sub-second page loads.',
    span: 'lg:col-span-2',
    detail: 'Architecture · Design Systems · Real-Time APIs',
  },
  {
    number: '02.',
    title: 'Mobile-First Applications',
    description:
      'Responsive touch-first interfaces for phones and tablets with offline resilience, media capture, and smooth 60fps navigation.',
    span: 'lg:col-span-1',
    detail: 'iOS & Android Web · Touch Ergonomics',
  },
  {
    number: '03.',
    title: 'AI & Workflow Automation',
    description:
      'Multilingual voice, document, and support assistants connected directly to operational databases without brittle glue scripts.',
    span: 'lg:col-span-1',
    detail: 'Voice Q&A · Multimodal Pipelines',
  },
  {
    number: '04.',
    title: 'Cloud Infrastructure & Data Security',
    description:
      'Strict authentication, role-scoped database rules, automated CI/CD deployments, and custom domain routing configured cleanly from day one.',
    span: 'lg:col-span-2',
    detail: 'Auth & RBAC · Edge Delivery · Custom Domains',
  },
];

const CASE_STUDIES: CaseStudy[] = [
  {
    id: 'cs_commerce',
    category: 'web',
    categoryLabel: 'Web Platforms',
    year: '2026',
    client: 'Kestrel Supply Co.',
    title: 'Multi-Warehouse Ordering Portal & Live Inventory',
    outcomeMetric: '+142% Qualified B2B Orders in 6 Months',
    summary:
      'Replaced spreadsheet quoting with a single-page ordering portal syncing stock across 4 regional hubs, cutting checkout load time from 3.4s to 0.6s.',
  },
  {
    id: 'cs_voice',
    category: 'automation',
    categoryLabel: 'Automation',
    year: '2026',
    client: 'MingleWaveChat Suite',
    title: 'Multilingual Voice, Naat/Audio Studio & Website AI Architecture',
    outcomeMetric: '12 Flagship Voices · 4 Languages · Live Studio',
    summary:
      'Built an interactive chat, voice-note, AI art, Naat/Nasheed audio mixer (with or without music), and live website code generator supporting Kashmiri, Urdu, Hindi, and English.',
  },
  {
    id: 'cs_field',
    category: 'mobile',
    categoryLabel: 'Mobile',
    year: '2025',
    client: 'Meridian Field Ops',
    title: 'Tablet & Phone Inspection Dispatch Companion',
    outcomeMetric: '99.94% Sync Reliability Across 620 Technicians',
    summary:
      'Engineered an offline-tolerant mobile inspection app with compressed photo capture, QR asset scanning, and instant supervisor reporting.',
  },
];

const PROCESS_STEPS = [
  {
    step: '01.',
    title: 'Technical Scope & Architecture',
    duration: 'Days 1–3',
    summary:
      'We map your core user flows, data rules, and deployment targets into a concrete build specification with zero bloated guesswork.',
  },
  {
    step: '02.',
    title: 'Full-Stack Engineering Sprints',
    duration: 'Days 4–14',
    summary:
      'Iterative builds deployed to live preview URLs every 48 hours so you test real interactions on phone and desktop continuously.',
  },
  {
    step: '03.',
    title: 'Hardening, Domain & Launch',
    duration: 'Days 15–18',
    summary:
      'End-to-end verification, security rule checks, custom domain SSL setup, and clean handoff documentation for your team.',
  },
];

const TECH_STACK = [
  {
    icon: Smartphone,
    title: 'Frontend & Mobile Web',
    items: ['React 19 & TypeScript', 'Tailwind Design Systems', 'PWA & Android APK Ready', '60fps Touch Interfaces'],
  },
  {
    icon: ShieldCheck,
    title: 'Realtime Data & Security',
    items: ['Firebase Auth & Google/GitHub SSO', 'Strict RBAC Security Rules', 'Cloud Firestore Live Sync', 'Encrypted Media Pipelines'],
  },
  {
    icon: Cpu,
    title: 'Multilingual AI & Audio Studio',
    items: ['Kashmiri, Urdu, Hindi & EN Voices', 'Naat/Song Composer (Music / Vocal-Only)', 'AI Art Studio & PNG Export', 'Live HTML/Tailwind Website Coder'],
  },
  {
    icon: Globe,
    title: 'Cloud & Edge Delivery',
    items: ['Node.js & Express APIs', 'Cloud Run Auto-Scaling', 'GitHub Pages & CDN Builds', 'Custom Domain & SSL Setup'],
  },
];

const STUDIO_SHOWCASE_TABS = [
  {
    id: 'voices',
    label: 'Kashmiri & 12 AI Voices',
    headline: 'Native Kashmiri (کٲشُر), Urdu, Hindi, and English voices crafted for warm, natural delivery.',
    description:
      'Includes dedicated Kashmiri Male & Female voices, Naat Khwan / Nasheed vocalists, Deep Storyteller, and Studio Host — switchable mid-conversation or in Settings.',
    highlights: [
      'کٲشُر / Kashmiri script + conversational Roman Kashmiri understanding',
      '12 Expressive Gemini TTS vocal profiles with instant device fallback',
      'Auto-detects script or locks to Kashmiri, Urdu, Hindi, or English',
    ],
    sampleLabel: 'Sample Kashmiri Greeting',
    sampleText: 'السلام علیکم! بہٕ چھُس منگل ویو چیٹ اسسٹنٹ۔ کٲشُر، اُردو، ہِندی یا انگریزی منٛز پرُژھِو۔',
  },
  {
    id: 'audio',
    label: 'Naat / Nasheed / Song Studio',
    headline: 'Compose original Naat, Nasheed, Kashmiri Kalam, or Songs — With Music or Pure Vocal Only.',
    description:
      'Select your recitation style and choose whether to blend a soft stereo harmonic accompaniment bed or keep pure a-cappella vocals, with instant WAV download.',
    highlights: [
      'Generates poetic metered verses tuned for singing and lyrical recitation',
      'One-tap toggle between With Background Music and Without Music (Vocal Only)',
      'Synthesizes downloadable stereo WAV tracks cached cleanly for replay',
    ],
    sampleLabel: 'Production Modes',
    sampleText: 'Naat · Nasheed · Song · Kashmiri Kalam · Urdu Poetry (WAV Export)',
  },
  {
    id: 'image',
    label: 'AI Image Studio',
    headline: 'Create vibrant bespoke illustrations, scenic Kashmir vistas, and poster art straight in chat.',
    description:
      'Describe any scene in natural language and inspect the generated high-resolution layered vector artwork with instant lightbox zoom and PNG export.',
    highlights: [
      '1024x1024 layered atmospheric artwork with gradients and rich detail',
      'One-click PNG rasterization and direct download inside the conversation',
      'Works seamlessly in both light & dark themes on mobile and desktop',
    ],
    sampleLabel: 'Prompt Example',
    sampleText: 'Golden sunrise over Dal Lake in Kashmir with wooden shikara boat and Zabarwan peaks',
  },
  {
    id: 'website',
    label: 'AI Website Code Builder',
    headline: 'Generate complete, responsive HTML5 + Tailwind CSS websites with Live Preview.',
    description:
      'Ask the assistant to build a landing page, portfolio, or store. Inspect syntax-formatted code, copy it with one tap, download the HTML file, or test it live inside an interactive sandbox.',
    highlights: [
      'Produces complete semantic HTML5, Tailwind styling, and working JS interactions',
      'In-chat interactive Live Preview modal without leaving MingleWaveChat',
      'One-tap Copy Code & standalone .html file download',
    ],
    sampleLabel: 'Output Artifact',
    sampleText: '<!doctype html> Responsive Site · Live Preview · Copy · Download .html',
  },
] as const;

const PRICING_TIERS = [
  {
    id: 'premium',
    name: 'NexxoraMSD Premium',
    timeline: 'Instant Access',
    monthlyPrice: '$29 / month',
    annualPrice: '$240 / year',
    annualNote: 'Save 31% billed annually ($20/mo)',
    scopeValue: 'NexxoraMSD Premium AI Suite',
    featured: true,
    summary:
      'Full flagship access across MingleWaveChat AI Studio, 12 Kashmiri/Urdu/Hindi/English voices, Naat & Audio Studio, AI Image Studio, Website Coder, and priority cloud SLA.',
    features: [
      'All 12 AI Voices incl. Kashmiri Male/Female & Naat Khwan',
      'AI Naat, Nasheed & Song Composer (With Music & Vocal-Only WAV)',
      'AI Image Studio with 1024px artwork & PNG export',
      'AI Website Code Builder with Live Sandbox Preview & HTML download',
    ],
  },
  {
    id: 'mvp',
    name: 'MVP Launch Sprint',
    timeline: '2–3 Weeks',
    monthlyPrice: '$1,500 – $3,000',
    annualPrice: '$1,500 – $3,000',
    annualNote: 'Fixed project milestone billing',
    scopeValue: 'Web Platform & SaaS',
    summary: 'Ideal for founders launching a focused web app, booking portal, or customer workspace.',
    features: [
      'Core user authentication & database schema',
      'Mobile-responsive UI in light & dark mode',
      'Live preview & custom domain deployment',
      '14 days post-launch bug & tuning support',
    ],
  },
  {
    id: 'growth',
    name: 'Growth Product Suite',
    timeline: '4–6 Weeks',
    monthlyPrice: '$3,500 – $7,500',
    annualPrice: '$3,500 – $7,500',
    annualNote: 'Full platform architecture scope',
    scopeValue: 'AI & Voice Automation',
    summary: 'Complete multi-role platform with AI automation, real-time messaging, or push notifications.',
    features: [
      'Full RBAC admin console & user management',
      'Multilingual AI assistant, voice or vision workflows',
      'Background Web Push & real-time sync listeners',
      'Security rules audit & performance hardening',
    ],
  },
  {
    id: 'retainer',
    name: 'Engineering Partner',
    timeline: 'Monthly Retainer',
    monthlyPrice: '$2,200 / month',
    annualPrice: '$1,850 / month',
    annualNote: 'Committed annual partner rate',
    scopeValue: 'Cloud Setup & Custom Domain',
    summary: 'Ongoing feature velocity, infrastructure maintenance, and dedicated technical support.',
    features: [
      'Weekly feature releases & UI refinements',
      '24h priority bug resolution & uptime checks',
      'Database optimization & quota tuning',
      'Direct engineering channel with NexxoraMSD',
    ],
  },
];

const TESTIMONIALS = [
  {
    quote:
      'NexxoraMSD turned our messy spreadsheet workflow into a fast B2B ordering portal in under three weeks. Orders doubled within the first quarter.',
    author: 'Tariq Mahmood',
    role: 'Operations Director · Kestrel Supply Co.',
  },
  {
    quote:
      'Their field dispatch companion works reliably on low-signal tablets and syncs every inspection photo without losing a single record.',
    author: 'Elena Vance',
    role: 'VP Field Operations · Meridian Field Ops',
  },
  {
    quote:
      'Clean architecture, strict database security, and multilingual Kashmiri, Urdu, and Hindi voice support our community actually enjoys using daily.',
    author: 'Dr. Aarav Mehta',
    role: 'Founder · Verve Care Clinics',
  },
];

const FAQS = [
  {
    q: 'What is included inside the NexxoraMSD Premium plan?',
    a: 'NexxoraMSD Premium unlocks priority studio throughput, all 12 Kashmiri, Urdu, Hindi, Naat Khwan, and English voices, WAV Naat/Nasheed/Song composition (with or without music), AI Image generation, and live HTML/Tailwind Website Code building plus direct engineering support.',
  },
  {
    q: 'Do we own 100% of the source code and cloud accounts for custom builds?',
    a: 'Yes. Every repository, Firebase/Cloud project, domain DNS, and build asset belongs completely to your organization from day one.',
  },
  {
    q: 'Can you integrate Kashmiri, Urdu, Hindi & English AI voice or WhatsApp-style messaging?',
    a: 'Yes — our MingleWaveChat platform showcases our real-time messaging, live calls, Kashmiri & Urdu/Hindi/English voice Q&A, audio studio, and background push notification stack.',
  },
  {
    q: 'How does support work after launch?',
    a: 'All builds include a warranty window for bug fixes, and our support team at support.nexxora.msd@gmail.com handles ongoing updates or NexxoraMSD Premium accounts.',
  },
];

export const NexxoraWebsite: React.FC<NexxoraWebsiteProps> = ({ onBack }) => {
  const [workFilter, setWorkFilter] = useState<WorkCategory>('all');
  const [studioTabId, setStudioTabId] = useState<(typeof STUDIO_SHOWCASE_TABS)[number]['id']>('voices');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [selectedPlanNotice, setSelectedPlanNotice] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [showcaseImgFailed, setShowcaseImgFailed] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const [leadName, setLeadName] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadScope, setLeadScope] = useState('NexxoraMSD Premium AI Suite');
  const [leadMessage, setLeadMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedLead, setSubmittedLead] = useState<{
    name: string;
    email: string;
    scope: string;
    message: string;
    deliveredAuto: boolean;
  } | null>(null);

  const buildMailtoHref = (
    name: string,
    email: string,
    scope: string,
    message: string
  ) => {
    const subject = encodeURIComponent(
      `NexxoraMSD Inquiry (${scope}) — ${name}`
    );
    const body = encodeURIComponent(
      `Name: ${name}\nEmail: ${email}\nProject Focus: ${scope}\n\nProject Summary:\n${message}`
    );
    return `mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`;
  };

  const filteredStudies =
    workFilter === 'all'
      ? CASE_STUDIES
      : CASE_STUDIES.filter((cs) => cs.category === workFilter);

  const handleCopyWebsiteUrl = () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}?site=nexxoramsd`;
    navigator.clipboard?.writeText(shareUrl);
    setCopiedUrl(true);
    window.setTimeout(() => setCopiedUrl(false), 2200);
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const trimmedName = leadName.trim();
    const trimmedEmail = leadEmail.trim();
    const trimmedMsg = leadMessage.trim();

    if (trimmedName.length < 2) {
      setFormError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFormError('Please enter a valid email address.');
      return;
    }
    if (trimmedMsg.length < 10) {
      setFormError('Please describe your project goals in at least 10 characters.');
      return;
    }

    setFormError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`https://formsubmit.co/ajax/${SUPPORT_EMAIL}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          name: trimmedName,
          email: trimmedEmail,
          scope: leadScope,
          message: trimmedMsg,
          _subject: `NexxoraMSD Inquiry (${leadScope}) from ${trimmedName}`,
          _replyto: trimmedEmail,
          _template: 'table',
          _captcha: 'false',
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        success?: string | boolean;
      };
      const deliveredAuto =
        res.ok && (data.success === 'true' || data.success === true);

      setSubmittedLead({
        name: trimmedName,
        email: trimmedEmail,
        scope: leadScope,
        message: trimmedMsg,
        deliveredAuto,
      });
    } catch {
      setSubmittedLead({
        name: trimmedName,
        email: trimmedEmail,
        scope: leadScope,
        message: trimmedMsg,
        deliveredAuto: false,
      });
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'NexxoraMSD — Connecting People, Everywhere.';
    return () => {
      document.title = prevTitle || 'MingleWaveChat';
    };
  }, []);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-[100dvh] h-full overflow-y-auto bg-[#FAFAFA] dark:bg-[#0A0E13] text-[#111827] dark:text-[#F3F4F6]">
      {/* Non-sticky return strip when opened from MingleWaveChat Settings */}
      {onBack && (
        <div className="bg-[#F1F5F9] dark:bg-[#111820] border-b border-black/[0.06] dark:border-white/[0.08] px-4 sm:px-8 py-2">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-4 text-xs">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 font-medium text-[#0F172A] dark:text-[#E2E8F0] hover:text-[#0F766E] dark:hover:text-[#2DD4BF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to MingleWaveChat Settings</span>
            </button>
            <button
              type="button"
              onClick={handleCopyWebsiteUrl}
              className="inline-flex items-center gap-1.5 font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedUrl ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                  <span>Website Link Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Website Link</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* 3-Zone Top Navigation Bar */}
      <header className="border-b border-black/[0.07] dark:border-white/[0.08] bg-white/90 dark:bg-[#0A0E13]/95">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#nexxora-top"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('nexxora-top');
            }}
            className="inline-flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-[#0F172A] dark:text-white whitespace-nowrap shrink-0"
          >
            <img
              src={ASSETS.nexxoraLogo}
              alt="NexxoraMSD logo"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover border border-black/10 dark:border-white/15 shrink-0"
            />
            <span>NexxoraMSD</span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#475569] dark:text-[#94A3B8]">
            <a
              href="#nexxora-product"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('nexxora-product');
              }}
              className="hover:text-[#0F172A] dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Products
            </a>
            <a
              href="#nexxora-capabilities"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('nexxora-capabilities');
              }}
              className="hover:text-[#0F172A] dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Capabilities
            </a>
            <a
              href="#nexxora-work"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('nexxora-work');
              }}
              className="hover:text-[#0F172A] dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Case Studies
            </a>
            <a
              href="#nexxora-pricing"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('nexxora-pricing');
              }}
              className="hover:text-[#0F172A] dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
            <a
              href="#nexxora-faq"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('nexxora-faq');
              }}
              className="hover:text-[#0F172A] dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              FAQ
            </a>
            <a
              href="#nexxora-contact"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('nexxora-contact');
              }}
              className="hover:text-[#0F172A] dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Contact
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => scrollToSection('nexxora-contact')}
              className="py-2 px-4 rounded-lg bg-[#0F766E] hover:bg-[#0D635C] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Start a Project
            </button>
          </div>
        </div>
      </header>

      <main id="nexxora-top">
        {/* Hero Split Section */}
        <section className="max-w-6xl mx-auto px-4 sm:px-8 pt-10 pb-12 sm:pt-14 sm:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <p className="text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF] tracking-wide">
                NexxoraMSD · Digital Product & Engineering Studio
              </p>
              <h1
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)' }}
                className="font-display font-bold leading-[1.08] tracking-tight text-[#0F172A] dark:text-white text-balance"
              >
                Custom web platforms and automated software built to ship fast.
              </h1>
              <p className="text-base text-[#475569] dark:text-[#CBD5E1] leading-relaxed max-w-xl">
                NexxoraMSD designs and engineers full-stack web applications, mobile-first tools, and multilingual AI workflows for growing teams that need dependable production software.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-1">
                <button
                  type="button"
                  onClick={() => scrollToSection('nexxora-contact')}
                  className="min-h-[44px] py-2.5 px-5 rounded-lg bg-[#0F766E] hover:bg-[#0D635C] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Schedule Discovery Call</span>
                  <ArrowUpRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('nexxora-work')}
                  className="min-h-[44px] py-2.5 px-4 rounded-lg border border-black/10 dark:border-white/15 text-sm font-medium text-[#0F172A] dark:text-[#E2E8F0] hover:bg-black/[0.03] dark:hover:bg-white/[0.05] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Explore Case Studies
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="w-full h-full min-h-[240px] aspect-[16/9] lg:aspect-auto rounded-2xl overflow-hidden border border-black/[0.08] dark:border-white/[0.08] bg-[#E2E8F0] dark:bg-[#141A23]">
                {!heroImgFailed ? (
                  <img
                    src={ASSETS.nexxoraHero}
                    alt="NexxoraMSD engineering studio workspace"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#F1F5F9] to-[#E2E8F0] dark:from-[#131A22] dark:to-[#0C1117]">
                    <Layers className="w-10 h-10 text-[#0F766E] dark:text-[#2DD4BF] mb-3" />
                    <div className="font-display text-lg font-semibold">NexxoraMSD Studio</div>
                    <div className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
                      Web Platforms · Mobile Apps · Automation
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Full-width 4-Column Proof Strip */}
          <div className="mt-10 sm:mt-14 grid grid-cols-2 lg:grid-cols-4 gap-6 py-6 border-y border-black/[0.07] dark:border-white/[0.08]">
            <div>
              <div className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] dark:text-white tabular-nums">
                42+
              </div>
              <div className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
                Client systems launched
              </div>
            </div>
            <div>
              <div className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] dark:text-white tabular-nums">
                99.94%
              </div>
              <div className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
                Verified production uptime
              </div>
            </div>
            <div>
              <div className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] dark:text-white tabular-nums">
                18 Days
              </div>
              <div className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
                Median MVP delivery window
              </div>
            </div>
            <div>
              <div className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] dark:text-white tabular-nums">
                14
              </div>
              <div className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
                Countries served globally
              </div>
            </div>
          </div>
        </section>

        {/* Flagship Product Spotlight: MingleWaveChat */}
        <section
          id="nexxora-product"
          className="max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-10"
        >
          <div className="rounded-2xl bg-gradient-to-br from-[#0F766E] to-[#0B4F4A] text-white p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center shadow-sm">
            <div className="lg:col-span-7 space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#99F6E4]">
                <MessageSquare className="w-4 h-4" />
                <span>Flagship Live Product</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-balance">
                MingleWaveChat — Real-Time Messaging, Calls & Multilingual AI Voice.
              </h2>
              <p className="text-sm text-[#CCFBF1] leading-relaxed max-w-2xl">
                Built in-house by NexxoraMSD, MingleWaveChat combines instant encrypted messaging, HD voice and video calls, Channels, Communities, AI Image Art, Naat/Song Audio Studio (with or without music), Website Coding, and a Kashmiri/Urdu/Hindi/English AI Assistant.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (onBack) {
                      onBack();
                    } else {
                      window.location.href = `${window.location.origin}${window.location.pathname}`;
                    }
                  }}
                  className="min-h-[44px] py-2.5 px-5 rounded-lg bg-white text-[#0F766E] hover:bg-[#F0FDFA] text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <span>{onBack ? 'Return to MingleWaveChat' : 'Open MingleWaveChat App'}</span>
                  <ArrowUpRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('nexxora-pricing')}
                  className="min-h-[44px] py-2.5 px-4 rounded-lg border border-white/30 text-white hover:bg-white/10 text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Crown className="w-4 h-4" />
                  <span>Explore NexxoraMSD Premium</span>
                </button>
              </div>
            </div>
            <div className="lg:col-span-5 grid grid-cols-2 gap-3 text-xs">
              <div className="p-4 rounded-xl bg-white/10 border border-white/15 space-y-1">
                <div className="font-semibold text-sm">Kashmiri · UR · HI · EN</div>
                <div className="text-[#CCFBF1]">12 expressive AI voices with live speech synthesis</div>
              </div>
              <div className="p-4 rounded-xl bg-white/10 border border-white/15 space-y-1">
                <div className="font-semibold text-sm">Naat & Audio Studio</div>
                <div className="text-[#CCFBF1]">Compose Naat, Nasheed & Songs with or without music</div>
              </div>
              <div className="p-4 rounded-xl bg-white/10 border border-white/15 space-y-1">
                <div className="font-semibold text-sm">AI Image & Website</div>
                <div className="text-[#CCFBF1]">1024px SVG/PNG artwork + live HTML website coder</div>
              </div>
              <div className="p-4 rounded-xl bg-white/10 border border-white/15 space-y-1">
                <div className="font-semibold text-sm">Strict Privacy</div>
                <div className="text-[#CCFBF1]">Verified OAuth + RBAC Firestore rules</div>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive AI Studio Explorer */}
        <section
          id="nexxora-studio"
          className="max-w-6xl mx-auto px-4 sm:px-8 py-8 sm:py-12"
        >
          <div className="rounded-2xl bg-white dark:bg-[#121820] border border-black/[0.07] dark:border-white/[0.08] p-6 sm:p-8 space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF] mb-1.5">
                  Interactive AI Suite Preview
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] dark:text-white">
                  Inside the upgraded NexxoraMSD AI Engine.
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 bg-[#F1F5F9] dark:bg-[#0D131A] p-1 rounded-xl">
                {STUDIO_SHOWCASE_TABS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setStudioTabId(t.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      studioTabId === t.id
                        ? 'bg-[#0F766E] text-white'
                        : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {(() => {
              const activeStudio =
                STUDIO_SHOWCASE_TABS.find((t) => t.id === studioTabId) ||
                STUDIO_SHOWCASE_TABS[0];
              const StudioIcon =
                activeStudio.id === 'audio'
                  ? Music
                  : activeStudio.id === 'image'
                    ? Sparkles
                    : activeStudio.id === 'website'
                      ? Code2
                      : Cpu;
              return (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center pt-2">
                  <div className="lg:col-span-7 space-y-4">
                    <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
                      <StudioIcon className="w-4 h-4" />
                      <span>{activeStudio.label}</span>
                    </div>
                    <h3 className="font-display text-xl font-bold text-[#0F172A] dark:text-white">
                      {activeStudio.headline}
                    </h3>
                    <p className="text-sm text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                      {activeStudio.description}
                    </p>
                    <ul className="space-y-2 text-xs text-[#334155] dark:text-[#CBD5E1]">
                      {activeStudio.highlights.map((h) => (
                        <li key={h} className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0 mt-0.5" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="lg:col-span-5 p-5 rounded-xl bg-[#F8FAFC] dark:bg-[#0D131A] border border-black/[0.06] dark:border-white/[0.08] space-y-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                      {activeStudio.sampleLabel}
                    </div>
                    <p
                      dir="auto"
                      className="text-sm font-medium text-[#0F172A] dark:text-white leading-relaxed"
                    >
                      {activeStudio.sampleText}
                    </p>
                    <div className="pt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (onBack) {
                            onBack();
                          } else {
                            window.location.href = `${window.location.origin}${window.location.pathname}`;
                          }
                        }}
                        className="py-2 px-3.5 rounded-lg bg-[#0F766E] hover:bg-[#0D635C] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>Try Inside MingleWaveChat</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLeadScope('NexxoraMSD Premium AI Suite');
                          setSelectedPlanNotice('NexxoraMSD Premium selected — complete your details below to activate.');
                          setLeadMessage(`Requesting NexxoraMSD Premium activation (${activeStudio.label}).`);
                          scrollToSection('nexxora-contact');
                        }}
                        className="py-2 px-3.5 rounded-lg border border-black/15 dark:border-white/15 text-xs font-semibold text-[#0F172A] dark:text-white hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                      >
                        Get Premium Access
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </section>

        {/* Capabilities Asymmetric Bento Grid */}
        <section
          id="nexxora-capabilities"
          className="max-w-6xl mx-auto px-4 sm:px-8 py-12 sm:py-16"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF] mb-2">
                Core Capabilities
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] dark:text-white text-balance">
                Engineering systems designed around measurable business operations.
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {CAPABILITIES.map((cap) => (
              <div
                key={cap.number}
                className={`${cap.span} p-6 sm:p-8 rounded-2xl bg-white dark:bg-[#121820] border border-black/[0.07] dark:border-white/[0.08] flex flex-col justify-between gap-6`}
              >
                <div className="space-y-3">
                  <div className="text-sm font-semibold text-[#0F766E] dark:text-[#2DD4BF] tabular-nums">
                    {cap.number}
                  </div>
                  <h3 className="font-display text-xl font-bold text-[#0F172A] dark:text-white">
                    {cap.title}
                  </h3>
                  <p className="text-sm text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                    {cap.description}
                  </p>
                </div>
                <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.07] text-xs text-[#64748B] dark:text-[#94A3B8]">
                  {cap.detail}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Case Studies & Adjacent Visual Showcase */}
        <section
          id="nexxora-work"
          className="bg-white dark:bg-[#0E131A] border-y border-black/[0.07] dark:border-white/[0.08]"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-8 py-12 sm:py-16 space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
              <div>
                <p className="text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF] mb-2">
                  Selected Case Studies
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] dark:text-white">
                  Verified delivery across web, mobile, and automation.
                </h2>
              </div>

              <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] dark:bg-[#171E28] rounded-lg overflow-x-auto">
                {(
                  [
                    { id: 'all', label: 'All Work' },
                    { id: 'web', label: 'Web Platforms' },
                    { id: 'mobile', label: 'Mobile' },
                    { id: 'automation', label: 'Automation' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setWorkFilter(tab.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      workFilter === tab.id
                        ? 'bg-white dark:bg-[#0A0E13] text-[#0F172A] dark:text-white shadow-xs'
                        : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-black/[0.07] dark:border-white/[0.08] bg-[#F1F5F9] dark:bg-[#141A23] aspect-[4/3] lg:aspect-auto">
                {!showcaseImgFailed ? (
                  <img
                    src={ASSETS.nexxoraShowcase}
                    alt="NexxoraMSD product showcase on desktop and tablet"
                    referrerPolicy="no-referrer"
                    onError={() => setShowcaseImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full min-h-[240px] flex flex-col items-center justify-center p-6 text-center">
                    <Layers className="w-8 h-8 text-[#0F766E] dark:text-[#2DD4BF] mb-2" />
                    <span className="text-sm font-semibold">NexxoraMSD Product Showcase</span>
                  </div>
                )}
              </div>

              <div className="lg:col-span-7 divide-y divide-black/[0.07] dark:divide-white/[0.08] border-y border-black/[0.07] dark:border-white/[0.08]">
                {filteredStudies.map((study) => (
                  <article key={study.id} className="py-5 space-y-2">
                    <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
                      <span>{study.client}</span>
                      <span aria-hidden="true">·</span>
                      <span>{study.categoryLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{study.year}</span>
                    </div>
                    <h3 className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
                      {study.title}
                    </h3>
                    <p className="text-sm font-semibold text-[#0F766E] dark:text-[#2DD4BF] tabular-nums">
                      {study.outcomeMetric}
                    </p>
                    <p className="text-sm text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                      {study.summary}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Process Section */}
        <section
          id="nexxora-process"
          className="max-w-6xl mx-auto px-4 sm:px-8 py-12 sm:py-16"
        >
          <div className="max-w-2xl mb-8">
            <p className="text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF] mb-2">
              Delivery Process
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] dark:text-white">
              From initial technical brief to production release in under three weeks.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {PROCESS_STEPS.map((item) => (
              <div
                key={item.step}
                className="p-6 rounded-2xl bg-white dark:bg-[#121820] border border-black/[0.07] dark:border-white/[0.08] space-y-3"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF] tabular-nums">
                    {item.step}
                  </span>
                  <span className="text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                    {item.duration}
                  </span>
                </div>
                <h3 className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
                  {item.title}
                </h3>
                <p className="text-sm text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                  {item.summary}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Technology Stack & Architecture */}
        <section className="bg-white dark:bg-[#0E131A] border-y border-black/[0.07] dark:border-white/[0.08]">
          <div className="max-w-6xl mx-auto px-4 sm:px-8 py-12 sm:py-16 space-y-8">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF] mb-2">
                Technology Stack
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] dark:text-white">
                Modern production foundations built for reliability and speed.
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {TECH_STACK.map((group) => {
                const Icon = group.icon;
                return (
                  <div
                    key={group.title}
                    className="p-5 rounded-2xl bg-[#FAFAFA] dark:bg-[#121820] border border-black/[0.07] dark:border-white/[0.08] space-y-3"
                  >
                    <Icon className="w-5 h-5 text-[#0F766E] dark:text-[#2DD4BF]" />
                    <h3 className="font-display text-base font-bold text-[#0F172A] dark:text-white">
                      {group.title}
                    </h3>
                    <ul className="space-y-1.5 text-xs text-[#475569] dark:text-[#CBD5E1]">
                      {group.items.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Engagement Packages & NexxoraMSD Premium Pricing */}
        <section
          id="nexxora-pricing"
          className="max-w-6xl mx-auto px-4 sm:px-8 py-12 sm:py-16 space-y-8"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF] mb-2">
                NexxoraMSD Premium & Build Plans
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] dark:text-white">
                Activate NexxoraMSD Premium or commission your custom build.
              </h2>
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F1F5F9] dark:bg-[#171E28] self-start">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  billingCycle === 'monthly'
                    ? 'bg-white dark:bg-[#0A0E13] text-[#0F172A] dark:text-white shadow-xs'
                    : 'text-[#64748B] dark:text-[#94A3B8]'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('annual')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  billingCycle === 'annual'
                    ? 'bg-white dark:bg-[#0A0E13] text-[#0F766E] dark:text-[#2DD4BF] shadow-xs'
                    : 'text-[#64748B] dark:text-[#94A3B8]'
                }`}
              >
                Annual · Save 31%
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {PRICING_TIERS.map((tier) => {
              const displayPrice =
                billingCycle === 'annual' ? tier.annualPrice : tier.monthlyPrice;
              return (
                <div
                  key={tier.id}
                  className={`p-6 rounded-2xl flex flex-col justify-between gap-6 border ${
                    tier.featured
                      ? 'bg-[#0F172A] text-white border-[#0F766E] ring-2 ring-[#0F766E]/40 shadow-md'
                      : 'bg-white dark:bg-[#121820] border-black/[0.07] dark:border-white/[0.08]'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`font-semibold inline-flex items-center gap-1.5 ${
                          tier.featured
                            ? 'text-[#2DD4BF]'
                            : 'text-[#0F766E] dark:text-[#2DD4BF]'
                        }`}
                      >
                        {tier.featured && <Crown className="w-3.5 h-3.5" />}
                        <span>{tier.timeline}</span>
                      </span>
                      {tier.featured && (
                        <span className="text-[11px] font-semibold text-[#99F6E4]">
                          Recommended
                        </span>
                      )}
                    </div>
                    <h3
                      className={`font-display text-xl font-bold ${
                        tier.featured ? 'text-white' : 'text-[#0F172A] dark:text-white'
                      }`}
                    >
                      {tier.name}
                    </h3>
                    <div>
                      <div
                        className={`font-display text-2xl font-bold tabular-nums ${
                          tier.featured ? 'text-white' : 'text-[#0F172A] dark:text-white'
                        }`}
                      >
                        {displayPrice}
                      </div>
                      <div
                        className={`text-[11px] mt-0.5 ${
                          tier.featured
                            ? 'text-[#94A3B8]'
                            : 'text-[#64748B] dark:text-[#94A3B8]'
                        }`}
                      >
                        {tier.annualNote}
                      </div>
                    </div>
                    <p
                      className={`text-xs leading-relaxed ${
                        tier.featured
                          ? 'text-[#CBD5E1]'
                          : 'text-[#475569] dark:text-[#CBD5E1]'
                      }`}
                    >
                      {tier.summary}
                    </p>
                    <ul
                      className={`space-y-2 pt-2 text-xs ${
                        tier.featured
                          ? 'text-[#E2E8F0]'
                          : 'text-[#475569] dark:text-[#CBD5E1]'
                      }`}
                    >
                      {tier.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2">
                          <CheckCircle2
                            className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                              tier.featured
                                ? 'text-[#2DD4BF]'
                                : 'text-[#0F766E] dark:text-[#2DD4BF]'
                            }`}
                          />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setLeadScope(tier.scopeValue);
                      setSelectedPlanNotice(
                        `${tier.name} (${displayPrice}) selected — submit your details below to get started.`
                      );
                      setLeadMessage(
                        `Interested in ${tier.name} (${displayPrice}, ${billingCycle} plan).`
                      );
                      scrollToSection('nexxora-contact');
                    }}
                    className={`w-full min-h-[42px] py-2 px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      tier.featured
                        ? 'bg-[#00A884] hover:bg-[#008F72] text-white'
                        : 'border border-black/15 dark:border-white/15 text-[#0F172A] dark:text-white hover:bg-black/[0.03] dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    {tier.featured ? 'Activate NexxoraMSD Premium' : `Select ${tier.name}`}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Client Reviews & Interactive FAQ */}
        <section
          id="nexxora-faq"
          className="max-w-6xl mx-auto px-4 sm:px-8 pb-12 sm:pb-16 space-y-12"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {TESTIMONIALS.map((item) => (
              <blockquote
                key={item.author}
                className="p-6 rounded-2xl bg-white dark:bg-[#121820] border border-black/[0.07] dark:border-white/[0.08] flex flex-col justify-between gap-4"
              >
                <p className="text-sm text-[#334155] dark:text-[#CBD5E1] leading-relaxed">
                  &ldquo;{item.quote}&rdquo;
                </p>
                <footer>
                  <div className="text-sm font-semibold text-[#0F172A] dark:text-white">
                    {item.author}
                  </div>
                  <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    {item.role}
                  </div>
                </footer>
              </blockquote>
            ))}
          </div>

          <div className="max-w-3xl space-y-4">
            <div>
              <p className="text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF] mb-1">
                Frequently Asked Questions
              </p>
              <h2 className="font-display text-2xl font-bold tracking-tight text-[#0F172A] dark:text-white">
                Common questions before starting your build.
              </h2>
            </div>

            <div className="divide-y divide-black/[0.07] dark:divide-white/[0.08] border-y border-black/[0.07] dark:border-white/[0.08]">
              {FAQS.map((faq, idx) => {
                const open = openFaqIdx === idx;
                return (
                  <div key={faq.q} className="py-4">
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(open ? null : idx)}
                      className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
                    >
                      <span className="text-sm font-semibold text-[#0F172A] dark:text-white">
                        {faq.q}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#64748B] shrink-0 transition-transform ${
                          open ? 'rotate-180 text-[#0F766E] dark:text-[#2DD4BF]' : ''
                        }`}
                      />
                    </button>
                    {open && (
                      <p className="mt-2.5 text-sm text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                        {faq.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Interactive Contact & Lead Form */}
        <section
          id="nexxora-contact"
          className="max-w-6xl mx-auto px-4 sm:px-8 pb-16"
        >
          <div className="rounded-2xl bg-white dark:bg-[#121820] border border-black/[0.07] dark:border-white/[0.08] p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-5 space-y-4">
              <div className="w-24 h-24 rounded-2xl overflow-hidden border border-black/10 dark:border-white/15 bg-[#040B14] shadow-sm">
                <img
                  src={ASSETS.nexxoraLogo}
                  alt="Nexxora MSD Technologies official emblem"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <p className="text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF]">
                Start a Conversation
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] dark:text-white text-balance">
                Tell NexxoraMSD what you are building next.
              </h2>
              <p className="text-sm text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                Share your product timeline and goals. We reply within one business day with a clear technical plan and cost estimate.
              </p>
              <div className="pt-2 space-y-1 text-sm text-[#475569] dark:text-[#CBD5E1]">
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className="inline-flex items-center gap-2 font-medium text-[#0F172A] dark:text-white hover:text-[#0F766E] dark:hover:text-[#2DD4BF] transition-colors"
                >
                  <Mail className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
                  <span>{SUPPORT_EMAIL}</span>
                </a>
              </div>
            </div>

            <div className="lg:col-span-7">
              {submittedLead ? (
                <div className="p-6 rounded-xl bg-[#F8FAFC] dark:bg-[#0D131A] border border-black/[0.07] dark:border-white/[0.08] space-y-3">
                  <CheckCircle2 className="w-8 h-8 text-[#0F766E] dark:text-[#2DD4BF]" />
                  <h3 className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
                    {submittedLead.deliveredAuto
                      ? `Inquiry sent to ${SUPPORT_EMAIL}`
                      : 'Complete sending via your Email App'}
                  </h3>
                  <p className="text-sm text-[#475569] dark:text-[#CBD5E1]">
                    {submittedLead.deliveredAuto
                      ? `Thank you, ${submittedLead.name}. Your ${submittedLead.scope} inquiry has been forwarded to ${SUPPORT_EMAIL} with reply-to ${submittedLead.email}. (First-time setup on a new site: check ${SUPPORT_EMAIL} Inbox/Spam once to activate FormSubmit.)`
                      : `Automatic delivery was blocked on this connection. Tap "Send via Email App" below to deliver your inquiry directly to ${SUPPORT_EMAIL}.`}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <a
                      href={buildMailtoHref(
                        submittedLead.name,
                        submittedLead.email,
                        submittedLead.scope,
                        submittedLead.message
                      )}
                      className="py-2 px-4 rounded-lg bg-[#0F766E] hover:bg-[#0D635C] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Send via Email App</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setSubmittedLead(null);
                        setLeadMessage('');
                      }}
                      className="py-2 px-4 rounded-lg border border-black/10 dark:border-white/15 text-xs font-semibold text-[#0F172A] dark:text-white hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                    >
                      Send Another Inquiry
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleContactSubmit} className="space-y-4">
                  {selectedPlanNotice && (
                    <div className="p-3 rounded-lg bg-[#0F766E]/10 border border-[#0F766E]/25 text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF]">
                      {selectedPlanNotice}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1.5">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        value={leadName}
                        onChange={(e) => setLeadName(e.target.value)}
                        placeholder="Saad Ahmed"
                        className="w-full px-3.5 py-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#0A0E13] border border-black/10 dark:border-white/15 text-sm text-[#0F172A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1.5">
                        Email Address
                      </label>
                      <input
                        type="email"
                        required
                        value={leadEmail}
                        onChange={(e) => setLeadEmail(e.target.value)}
                        placeholder="you@company.com"
                        className="w-full px-3.5 py-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#0A0E13] border border-black/10 dark:border-white/15 text-sm text-[#0F172A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1.5">
                      Project Focus / Plan
                    </label>
                    <select
                      value={leadScope}
                      onChange={(e) => setLeadScope(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#0A0E13] border border-black/10 dark:border-white/15 text-sm text-[#0F172A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                    >
                      <option value="NexxoraMSD Premium AI Suite">NexxoraMSD Premium AI Suite</option>
                      <option value="Web Platform & SaaS">Web Platform & SaaS</option>
                      <option value="Mobile-First Application">Mobile-First Application</option>
                      <option value="AI & Voice Automation">AI & Voice Automation</option>
                      <option value="Cloud Setup & Custom Domain">Cloud Setup & Custom Domain</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1.5">
                      Project Summary
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={leadMessage}
                      onChange={(e) => setLeadMessage(e.target.value)}
                      placeholder="Describe the platform or feature you want to build..."
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#0A0E13] border border-black/10 dark:border-white/15 text-sm text-[#0F172A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F766E] resize-none"
                    />
                  </div>

                  {formError && (
                    <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-700 dark:text-red-400">
                      {formError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[44px] py-2.5 px-6 rounded-lg bg-[#0F766E] hover:bg-[#0D635C] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Sending Inquiry...</span>
                      </>
                    ) : (
                      <span>Submit Project Inquiry</span>
                    )}
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#0A0E13]">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#64748B] dark:text-[#94A3B8]">
          <div className="flex items-center gap-3">
            <img
              src={ASSETS.nexxoraLogo}
              alt="NexxoraMSD"
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-full object-cover border border-black/10 dark:border-white/15 shrink-0"
            />
            <span className="font-display text-sm font-bold text-[#0F172A] dark:text-white">
              NexxoraMSD
            </span>
            <span aria-hidden="true">·</span>
            <span>© 2026 NexxoraMSD</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a
              href="#nexxora-capabilities"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('nexxora-capabilities');
              }}
              className="hover:text-[#0F172A] dark:hover:text-white transition-colors"
            >
              Capabilities
            </a>
            <a
              href="#nexxora-work"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('nexxora-work');
              }}
              className="hover:text-[#0F172A] dark:hover:text-white transition-colors"
            >
              Case Studies
            </a>
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="hover:text-[#0F172A] dark:hover:text-white transition-colors"
            >
              {SUPPORT_EMAIL}
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
