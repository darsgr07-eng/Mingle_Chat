import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Layers,
  Loader2,
  Mail,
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
    title: 'Multilingual Voice & Photo Assistant Architecture',
    outcomeMetric: '28 hrs/week Manual Triage Automated',
    summary:
      'Built an interactive chat, voice-note, and live audio assistant supporting Urdu, Hindi, and English with real-time cloud synchronization.',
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

export const NexxoraWebsite: React.FC<NexxoraWebsiteProps> = ({ onBack }) => {
  const [workFilter, setWorkFilter] = useState<WorkCategory>('all');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [showcaseImgFailed, setShowcaseImgFailed] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const [leadName, setLeadName] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadScope, setLeadScope] = useState('Web Platform & SaaS');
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

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#475569] dark:text-[#94A3B8]">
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
              href="#nexxora-process"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('nexxora-process');
              }}
              className="hover:text-[#0F172A] dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Process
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
                      Project Focus
                    </label>
                    <select
                      value={leadScope}
                      onChange={(e) => setLeadScope(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#0A0E13] border border-black/10 dark:border-white/15 text-sm text-[#0F172A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                    >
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
